"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { navigateInternal } from "@/lib/safeNavigation";
import { ArrowRight, Banknote, Leaf, Package } from "lucide-react";
import Image from "next/image";
import { Navigation } from "./Navigation";
import { Collection, Photo } from "./Shop";
import { Alert } from "@/components/ui/alert";
import "./home.css";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  collections,
  collectionProducts,
  formatPackageSize,
  getCatalogProducts,
  isUpcoming,
  matchesSearchText,
  mapProductCards,
  type ProductCardData,
} from "@/lib/catalog";
import {
  checkAuthSession,
  clearAuthSession,
  currentReturnPath,
  hasAuthSession,
  redirectToLogin,
  requireAuthentication,
} from "@/lib/authSession";

interface Category {
  id: string;
  name: string;
  imageUrl?: string | null;
}

interface CartApiItem {
  id?: string;
  quantity?: number | string;
  productVariant?: { id?: string };
  variant?: { id?: string };
  productVariantId?: string;
  variantId?: string;
}

const getCollection = <T,>(value: unknown): T[] => {
  if (Array.isArray(value)) {
    return value as T[];
  }

  if (value && typeof value === "object") {
    const data = value as {
      products?: unknown;
      data?: unknown;
      items?: unknown;
    };

    if (Array.isArray(data.products)) {
      return data.products as T[];
    }

    if (Array.isArray(data.data)) {
      return data.data as T[];
    }

    if (Array.isArray(data.items)) {
      return data.items as T[];
    }
  }

  return [];
};

function HomeLoadingSkeleton() {
  return (
    <div className="space-y-10" role="status" aria-label="Loading homepage content">
      <div className="rounded-3xl bg-white p-6">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="mt-5 h-12 w-2/3" />
        <Skeleton className="mt-3 h-5 w-1/2" />
        <Skeleton className="mt-6 h-11 w-32 rounded-full" />
      </div>
      <section>
        <Skeleton className="h-7 w-52" />
        <div className="mt-5 grid grid-cols-2 gap-3 min-[390px]:grid-cols-3 md:grid-cols-6 md:gap-5">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="rounded-2xl bg-white p-2">
              <Skeleton className="aspect-[5/4] w-full rounded-xl" />
              <Skeleton className="mx-auto mt-3 h-4 w-3/4" />
            </div>
          ))}
        </div>
      </section>
      {Array.from({ length: 2 }, (_, section) => (
        <section key={section}>
          <Skeleton className="h-7 w-44" />
          <div className="mt-5 grid grid-flow-col auto-cols-[55%] gap-3 overflow-hidden sm:auto-cols-[32%] md:auto-cols-[24%] lg:auto-cols-[19%]">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="rounded-2xl border border-brand-border bg-white p-3">
                <Skeleton className="aspect-square w-full rounded-xl" />
                <Skeleton className="mt-3 h-5 w-4/5" />
                <Skeleton className="mt-2 h-4 w-1/2" />
                <Skeleton className="mt-4 h-10 w-full rounded-xl" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export default function Home() {
  const router = useRouter();
  const [products, setProducts] = useState<ProductCardData[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [wishlistIds, setWishlistIds] = useState(new Map<string, string>());
  const [cartQuantities, setCartQuantities] = useState<Record<string, number>>({});
  const [cartItemIds, setCartItemIds] = useState<Record<string, string>>({});

  const [search, setSearch] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [categoryError, setCategoryError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const fetchProducts = useCallback(async (searchQuery?: string) => {
    try {
      const response = await axios.get(`${API_URL}/products`, {
        params: searchQuery?.trim() ? { search: searchQuery.trim() } : undefined,
      });
      const catalogProducts = getCatalogProducts(response.data?.data);
      setProducts(mapProductCards(catalogProducts));
      setCatalogError(null);
    } catch {
      setProducts([]);
      setCatalogError("Unable to load products. Please try again.");
      toast.error("Unable to load products.");
    }
  }, []);

  const fetchCategories = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/categories`);

      setCategoryError(false);
      setCategories(getCollection<Category>(response.data?.data));
    } catch {
      setCategoryError(true);
      toast.error("Unable to load categories.");
    }
  }, []);

  const fetchWishlist = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/wishlist`, {
        withCredentials: true,
      });

      const wishlistData = getCollection<{
        id: string;
        subProductId: string;
      }>(response.data?.data);

      const ids = new Map<string, string>(wishlistData.map((item) => [item.subProductId, item.id]));
      setWishlistIds(ids);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        clearAuthSession();
        setWishlistIds(new Map());
      } else {
        toast.error("Unable to sync shopping data.");
      }
    }
  }, []);

  const syncCartState = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/cart`, {
        withCredentials: true,
      });

      const cartItems = getCollection<CartApiItem>(response.data?.data);
      const nextQuantities: Record<string, number> = {};
      const nextItemIds: Record<string, string> = {};

      cartItems.forEach((item) => {
        const variantId =
          item.productVariant?.id ?? item.variant?.id ?? item.productVariantId ?? item.variantId;

        if (!variantId) {
          return;
        }

        const quantity = Number(item.quantity ?? 1);
        nextQuantities[variantId] = quantity;

        if (item.id) {
          nextItemIds[variantId] = item.id;
        }
      });

      setCartQuantities(nextQuantities);
      setCartItemIds(nextItemIds);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        clearAuthSession();
      } else {
        toast.error("Unable to sync shopping data.");
      }
      setCartQuantities({});
      setCartItemIds({});
    }
  }, []);

  useEffect(() => {
    const loadHomeData = async () => {
      const initialQuery = new URLSearchParams(window.location.search).get("q") ?? "";
      setSearch(initialQuery);
      setSubmittedQuery(initialQuery);
      setLoading(true);

      try {
        const requests = [fetchProducts(initialQuery), fetchCategories()];
        try {
          if (await checkAuthSession()) {
            setAuthenticated(true);
            requests.push(fetchWishlist(), syncCartState());
          }
        } catch {
          toast.error("Unable to verify your account.");
        }
        await Promise.all(requests);
      } catch {
        toast.error("Unable to verify your account or load home data.");
      } finally {
        setLoading(false);
      }
    };

    loadHomeData();
  }, [fetchCategories, fetchProducts, fetchWishlist, syncCartState]);

  useEffect(() => {
    if (!loading && !submittedQuery && window.location.hash === "#new") {
      document.getElementById("new")?.scrollIntoView();
    }
  }, [loading, submittedQuery]);

  useEffect(() => {
    const syncFromHistory = () => {
      const query = new URLSearchParams(window.location.search).get("q") ?? "";
      setSearch(query);
      setSubmittedQuery(query);
      setLoading(true);
      void fetchProducts(query).finally(() => setLoading(false));
    };
    window.addEventListener("popstate", syncFromHistory);
    return () => window.removeEventListener("popstate", syncFromHistory);
  }, [fetchProducts]);

  const hasSearch = submittedQuery.trim().length > 0;

  const filteredProducts = useMemo(() => {
    if (!hasSearch) {
      return products;
    }

    return products.filter(
      (product) =>
        product.isAvailable &&
        !isUpcoming(product.badges) &&
        matchesSearchText(
          [
            product.productName,
            product.subProductName,
            product.description,
            product.categoryName,
            ...product.badges,
            ...product.variants.flatMap((variant) => [
              variant.sku ?? "",
              variant.name,
              formatPackageSize(variant),
            ]),
          ],
          submittedQuery,
        ),
    );
  }, [hasSearch, products, submittedQuery]);

  const handleWishlist = async (product: ProductCardData) => {
    const savedId = wishlistIds.get(product.subProductId);
    const action = {
      kind: "wishlist" as const,
      subProductId: product.subProductId,
      returnTo: currentReturnPath(),
    };

    if (!(await requireAuthentication(router, action))) {
      return;
    }

    try {
      const key = product.subProductId;
      const response = savedId
        ? await axios.delete(`${API_URL}/wishlist/${savedId}`, { withCredentials: true })
        : await axios.post(`${API_URL}/wishlist`, { subProductId: key }, { withCredentials: true });
      setWishlistIds((previous) => {
        const next = new Map(previous);
        if (savedId) next.delete(key);
        else next.set(key, response.data.data.id);
        return next;
      });
      window.dispatchEvent(new Event("wishlistAdded"));
      toast.success(savedId ? "Removed from wishlist." : "Added to wishlist.");
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) {
          redirectToLogin(router, action);
          return;
        }

        toast.error("Unable to update wishlist.");
      } else {
        toast.error("Unable to update wishlist.");
      }
    }
  };

  const updateCartQuantity = async (
    product: ProductCardData,
    nextQuantity: number,
    mode: "add" | "set" = "set",
  ) => {
    if (!product.variantId) {
      toast.error("Please choose another package.");
      return;
    }

    if (nextQuantity > product.stock && nextQuantity > (cartQuantities[product.variantId] ?? 0)) {
      toast.error("Please try a smaller quantity.");
      return;
    }

    const cartItemId = cartItemIds[product.variantId];
    const action = {
      kind: "cart" as const,
      productVariantId: product.variantId,
      quantity: nextQuantity,
      mode: hasAuthSession() ? "set" : mode,
      cartItemId,
      returnTo: currentReturnPath(),
    };

    if (!(await requireAuthentication(router, action))) {
      return;
    }

    try {
      if (nextQuantity <= 0) {
        if (cartItemId) {
          await axios.delete(`${API_URL}/cart/items/${cartItemId}`, {
            withCredentials: true,
          });
        }
      } else if (cartItemId) {
        await axios.patch(
          `${API_URL}/cart/items/${cartItemId}`,
          { quantity: nextQuantity },
          { withCredentials: true },
        );
      } else {
        await axios.post(
          `${API_URL}/cart/items`,
          {
            productVariantId: product.variantId,
            quantity: nextQuantity,
          },
          { withCredentials: true },
        );
      }

      await syncCartState();
      window.dispatchEvent(new Event("cartUpdated"));

      if (nextQuantity > 0) {
        toast.success(`${product.productName} quantity updated.`);
      }
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) {
          redirectToLogin(router, action);
          return;
        }

        toast.error("Unable to update cart quantity.");
      } else {
        toast.error("Unable to update cart quantity.");
      }
    }
  };

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await task();
    } finally {
      setBusy(false);
    }
  }
  const actions = {
    saved: wishlistIds,
    quantities: cartQuantities,
    busy,
    wishlist: (p: ProductCardData) => run(() => handleWishlist(p)),
    change: (p: ProductCardData, q: number, m?: "add" | "set") =>
      run(() => updateCartQuantity(p, q, m)),
  };
  const notice = loading ? (
    <HomeLoadingSkeleton />
  ) : catalogError ? (
    <Alert>
      {catalogError}
      <button className="" onClick={() => void fetchProducts()}>
        Retry
      </button>
    </Alert>
  ) : !filteredProducts.length ? (
    <p role="status">
      {hasSearch ? "No products match your search." : "No products available yet."}
    </p>
  ) : null;
  return (
    <div className="storefront">
      <Navigation
        search={search}
        setSearch={setSearch}
        count={Object.values(cartQuantities).reduce((a, b) => a + b, 0)}
        authenticated={authenticated}
        onSearch={() => {
          const query = search.trim();
          setSubmittedQuery(query);
          navigateInternal(
            router,
            query ? "/home?q=" + encodeURIComponent(query) : "/home",
            window.location.origin,
          );
          setLoading(true);
          void fetchProducts(query).finally(() => setLoading(false));
        }}
        onClearSearch={() => {
          const hadSubmittedQuery = submittedQuery.trim().length > 0;
          setSubmittedQuery("");
          if (hadSubmittedQuery) {
            setLoading(true);
            void fetchProducts().finally(() => setLoading(false));
          }
        }}
        onNavigateCleanup={() => setSubmittedQuery("")}
      />
      <main className="wrap">
        {hasSearch ? (
          (notice ?? (
            <Collection
              title="Search results"
              carousel={false}
              items={filteredProducts}
              actions={actions}
            />
          ))
        ) : (
          <>
            <div>
              <section className="relative isolate overflow-hidden rounded-3xl bg-white">
                <Image
                  src="/images/about-story.png"
                  alt="Protein Bay bites, almonds and seeds"
                  fill
                  priority
                  sizes="(min-width:2560px) 1440px, 58vw"
                  className="-z-10 ml-auto max-w-[59%] object-cover object-[45%_center]"
                />
                <div className="hero relative">
                  <div className="hero-copy w-[54%]">
                    <p className="mb-3 text-[10px] font-bold tracking-[.18em] text-brand-forest uppercase md:text-sm">
                      Protein Bay
                    </p>
                    <h1 className="text-[clamp(1.7rem,5.4vw,6.5rem)] leading-[1.02] font-extrabold tracking-tight">
                      Snack time,
                      <br />
                      <span className="text-brand-forest">sorted.</span>
                    </h1>
                    <p className="mt-4 hidden max-w-xs text-lg md:block">
                      Discover everyday favourites made with millets, nuts and seeds.
                    </p>
                    <Button
                      asChild
                      variant="gold"
                      className="mt-5 h-11 rounded-full px-5 font-bold"
                    >
                      <Link href="/categories">
                        Shop now <ArrowRight />
                      </Link>
                    </Button>
                  </div>
                </div>
              </section>
              <div className="mt-3 grid grid-cols-3 divide-x rounded-2xl bg-white py-4 text-center text-xs font-semibold md:text-base">
                {(
                  [
                    [Leaf, "Natural ingredients"],
                    [Package, "Choice of packs"],
                    [Banknote, "Pay on delivery"],
                  ] as const
                ).map(([Icon, label]) => (
                  <div
                    key={String(label)}
                    className="flex flex-col items-center justify-center gap-2 px-2 md:flex-row"
                  >
                    <Icon className="text-brand-forest" size={21} />
                    <span>{String(label)}</span>
                  </div>
                ))}
              </div>
            </div>
            <section>
              <h2 className="mb-5">Shop by Category</h2>
              {categoryError ? (
                <Alert>
                  Unable to load categories.
                  <button className="" onClick={fetchCategories}>
                    Retry
                  </button>
                </Alert>
              ) : loading ? (
                <Skeleton className="h-32" />
              ) : !categories.length ? (
                <p>No categories available yet.</p>
              ) : (
                <div className="grid grid-cols-2 gap-3 min-[390px]:grid-cols-3 md:gap-5 lg:grid-cols-6">
                  {categories.map((c) => (
                    <Link
                      key={c.id}
                      href={"/categories?categoryId=" + c.id}
                      className="group pb-category-card overflow-hidden rounded-2xl bg-white p-2 text-center shadow-sm"
                    >
                      <div className="relative aspect-[5/4] overflow-hidden rounded-xl">
                        <Photo
                          src={
                            c.imageUrl ||
                            products.find((p) => p.categoryId === c.id && p.imageUrls.length)
                              ?.imageUrls[0]
                          }
                          sizes="(min-width:1024px) 16vw, (min-width:390px) 33vw, 50vw"
                        />
                      </div>
                      <span className="block py-2 text-sm font-bold md:text-base">{c.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
            {notice ??
              collections.map(({ key, title }) => {
                const items = collectionProducts(products, key);
                return items.length ? (
                  <Collection
                    key={key}
                    collection={key}
                    title={title}
                    items={key === "new" ? items.slice(0, 12) : items}
                    actions={actions}
                  />
                ) : null;
              })}
            <section className="reveal">
              <h2>Why Choose Protein Bay?</h2>
              <div className="mt-5 grid gap-5 md:grid-cols-3 md:gap-10">
                {[
                  [
                    "Check the ingredients",
                    "Explore what goes into each recipe before you choose.",
                  ],
                  ["Pick your pack", "Choose a size that fits your routine and budget."],
                  ["Save your favourites", "Keep a wishlist of the packs you want to try next."],
                ].map(([title, copy]) => (
                  <div key={title} className="border-l-2 border-brand-gold pl-4">
                    <h3 className="text-lg font-bold text-brand-forest">{title}</h3>
                    <p className="mt-1">{copy}</p>
                  </div>
                ))}
              </div>
            </section>
            <section className="story reveal">
              <div className="relative overflow-hidden rounded-3xl">
                <Image
                  src="/images/about-story.png"
                  alt="Protein Bay bites with grains, almonds and seeds"
                  fill
                  sizes="(min-width:768px) 47vw, 95vw"
                  className="object-cover object-[center_65%]"
                />
              </div>
              <div className="story-copy">
                <p className="flex items-center gap-3 text-xs font-bold tracking-[.2em] text-brand-forest">
                  <span className="h-0.5 w-9 bg-brand-gold" />
                  OUR STORY
                </p>
                <h2>Healthy snacking, made simple.</h2>
                <p>
                  Protein Bay started with a simple mission to make healthy snacking easy, tasty and
                  accessible for everyone.
                </p>
                <p>
                  We use natural ingredients like millets and seeds to make everyday snacks without
                  compromising on taste.
                </p>
                <Button asChild variant="gold" className="h-11 rounded-full px-6 font-bold">
                  <Link href="/about-us">
                    Read Our Story <ArrowRight />
                  </Link>
                </Button>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
