"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { FaHeart, FaShoppingBag } from "react-icons/fa";
import { FiShoppingCart } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import { WishlistButton } from "@/components/storefront/wishlist-button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "react-toastify";
import { ShopError } from "../ShopState";
import { clearAuthSession, redirectToLogin, requireAuthentication } from "@/lib/authSession";
import { navigateInternal } from "@/lib/safeNavigation";

import {
  formatPackageSize,
  formatProductDisplayName,
  isUpcoming,
  type CatalogPackageVariant,
  type CatalogSubProduct,
} from "@/lib/catalog";

type WishlistRow = {
  id: string;
  subProduct: CatalogSubProduct & { product: { id: string; name: string } };
};

type WishlistItem = {
  id: string;
  href: string;
  searchText: string;

  name: string;
  subtitle: string;

  variantId: string;
  variantName: string;
  available: boolean;

  price: number;
  mrp: number;

  image: string;

  rating: number;
  reviewCount: number;

  badges: string[];
  variants: CatalogPackageVariant[];
};

const API_URL = process.env.NEXT_PUBLIC_API_URL;

const searchableText = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(searchableText).filter(Boolean).join(" ");
  return "";
};

const Wishlist = () => {
  const router = useRouter();
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [cartQuantities, setCartQuantities] = useState<Record<string, number>>({});
  const [searchQuery, setSearchQuery] = useState("");

  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    const handleWishlistSearch = (event: Event) => {
      const query = (event as CustomEvent<unknown>).detail;
      setSearchQuery(typeof query === "string" ? query : "");
    };
    window.addEventListener("wishlistSearchChange", handleWishlistSearch);
    return () => window.removeEventListener("wishlistSearchChange", handleWishlistSearch);
  }, []);

  //  FETCH WISHLIST

  useEffect(() => {
    const fetchWishlist = async () => {
      const action = {
        kind: "navigate" as const,
        returnTo: "/wishlist" as const,
      };

      const authorized = await requireAuthentication(router, action, () => {
        setFailed(true);
        setLoading(false);
      });
      if (!authorized) return;

      try {
        setLoading(true);

        const response = await axios.get(`${API_URL}/wishlist`, {
          withCredentials: true,
        });

        if (!response.data?.success) {
          throw new Error(response.data?.message || "Failed to fetch wishlist");
        }

        const wishlistData = response.data?.data ?? [];

        const mappedItems: WishlistItem[] = wishlistData.map((item: WishlistRow) => {
          const product = item.subProduct;
          const variant =
            product.productVariants.find((v) => v.isActive && v.stock > 0) ??
            product.productVariants.find((v) => v.isActive);
          const allVariantTerms = product.productVariants.flatMap((productVariant) => [
            formatPackageSize(productVariant),
            productVariant.sku ?? "",
          ]);
          const searchText = [
            product.product.name,
            product.name,
            product.shortDescription,
            product.description,
            variant ? formatPackageSize(variant) : "",
            variant?.sku,
            searchableText(product.tags),
            searchableText(product.badges),
            ...allVariantTerms,
          ]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase();

          return {
            id: item.id,

            href: "/products/" + product.product.id + "?subProductId=" + product.id,
            searchText,
            name: formatProductDisplayName(product.product.name, product.name),
            subtitle: product.shortDescription || "",

            variantId: variant?.id ?? "",

            variantName: variant ? formatPackageSize(variant) : "",
            available:
              product.isActive && !isUpcoming(product.badges) && !!variant && variant.stock > 0,

            price: Number(variant?.price ?? 0),

            mrp: Number(variant?.mrp ?? 0),

            image:
              (Array.isArray(product.imageUrls) && product.imageUrls[0]) || "/images/cookie.jpg",

            rating: Number(product?.rating ?? 0),

            reviewCount: Number(product?.reviewCount ?? 0),

            badges: Array.isArray(product?.badges) ? product.badges : [],
            variants: product.productVariants,
          };
        });

        setWishlistItems(mappedItems);
        setSelectedVariants(
          Object.fromEntries(mappedItems.map((item) => [item.id, item.variantId])),
        );
        try {
          const cartResponse = await axios.get(`${API_URL}/cart`, { withCredentials: true });
          const cartRows: Array<{ variant?: { id?: string }; quantity?: number }> = Array.isArray(
            cartResponse.data?.data?.items,
          )
            ? cartResponse.data.data.items
            : [];
          const cartEntries = cartRows
            .map((row): [string, number] | null =>
              row.variant?.id ? [row.variant.id, Number(row.quantity ?? 0)] : null,
            )
            .filter((entry): entry is [string, number] => entry !== null);
          setCartQuantities(Object.fromEntries(cartEntries));
        } catch {
          // Wishlist content remains usable if the optional cart synchronisation fails.
          setCartQuantities({});
        }
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          clearAuthSession();
          redirectToLogin(router, action);
          return;
        }

        setFailed(true);

        setWishlistItems([]);
      } finally {
        setLoading(false);
      }
    };

    fetchWishlist();
  }, [router]);

  const normalizedSearch = searchQuery.trim().toLocaleLowerCase();
  const searchTerms = normalizedSearch.split(/\s+/).filter(Boolean);
  const visibleWishlistItems = normalizedSearch
    ? wishlistItems.filter((item) => searchTerms.every((term) => item.searchText.includes(term)))
    : wishlistItems;

  const clearWishlistSearch = () => {
    setSearchQuery("");
    window.dispatchEvent(new Event("wishlistSearchClear"));
  };

  //  REMOVE FROM WISHLIST

  const removeFromWishlist = async (wishlistId: string) => {
    const action = {
      kind: "navigate" as const,
      returnTo: "/wishlist" as const,
    };

    if (!(await requireAuthentication(router, action))) {
      return;
    }

    try {
      setRemovingId(wishlistId);

      await axios.delete(`${API_URL}/wishlist/${wishlistId}`, {
        withCredentials: true,
      });

      setWishlistItems((current) => current.filter((item) => item.id !== wishlistId));
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        clearAuthSession();
        redirectToLogin(router, action);
        return;
      }
      toast.error("Unable to remove this item.");
    } finally {
      setRemovingId(null);
    }
  };

  const handleAddToCart = async (item: WishlistItem) => {
    if (adding) return;
    const action = {
      kind: "cart" as const,
      productVariantId: item.variantId,
      quantity: 1,
      mode: "add" as const,
      returnTo: "/wishlist",
    };

    if (!(await requireAuthentication(router, action))) {
      return;
    }

    try {
      setAdding(item.id);
      const response = await axios.post(
        `${API_URL}/cart/items`,
        {
          productVariantId: item.variantId,
          quantity: 1,
        },
        {
          withCredentials: true,
        },
      );
      if (response.data?.success) {
        setCartQuantities((current) => ({
          ...current,
          [item.variantId]: (current[item.variantId] ?? 0) + 1,
        }));
        toast.success("Item added to cart successfully!");
        window.dispatchEvent(new Event("cartUpdated"));
      } else {
        toast.error("Unable to add this item.");
      }
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        redirectToLogin(router, action);
        return;
      }
      toast.error("Unable to add this item.");
    } finally {
      setAdding(null);
    }
  };

  const updateCartQuantity = async (item: WishlistItem, quantity: number) => {
    if (!item.variantId) return;
    const action = {
      kind: "cart" as const,
      productVariantId: item.variantId,
      quantity,
      mode: "set" as const,
      returnTo: "/wishlist",
    };
    if (!(await requireAuthentication(router, action))) return;
    try {
      setAdding(item.id);
      const current = cartQuantities[item.variantId] ?? 0;
      if (quantity <= 0) {
        const cartResponse = await axios.get(`${API_URL}/cart`, { withCredentials: true });
        const row = (cartResponse.data?.data?.items ?? []).find(
          (entry: { variant?: { id?: string } }) => entry.variant?.id === item.variantId,
        );
        if (row?.id)
          await axios.delete(`${API_URL}/cart/items/${row.id}`, { withCredentials: true });
      } else if (current > 0) {
        const cartResponse = await axios.get(`${API_URL}/cart`, { withCredentials: true });
        const row = (cartResponse.data?.data?.items ?? []).find(
          (entry: { variant?: { id?: string } }) => entry.variant?.id === item.variantId,
        );
        if (row?.id)
          await axios.patch(
            `${API_URL}/cart/items/${row.id}`,
            { quantity },
            { withCredentials: true },
          );
      } else {
        await axios.post(
          `${API_URL}/cart/items`,
          { productVariantId: item.variantId, quantity },
          { withCredentials: true },
        );
      }
      setCartQuantities((currentState) => ({ ...currentState, [item.variantId]: quantity }));
      window.dispatchEvent(new Event("cartUpdated"));
    } catch {
      toast.error("Unable to update your cart.");
    } finally {
      setAdding(null);
    }
  };

  if (failed) return <ShopError message="We couldn't load your wishlist." />;

  if (loading) {
    return (
      <main className="shop-page">
        <div className="shop-wrap">
          <div>
            {/* Heading */}
            <Skeleton className="h-8 w-48 rounded-lg" />

            {/* Subtitle */}
            <Skeleton className="mt-3 h-4 w-72" />

            {/* Product Cards */}
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((item) => (
                <div key={item} className="rounded-2xl border border-brand-border bg-white p-4">
                  {/* Product Image */}
                  <Skeleton className="aspect-square w-full rounded-xl" />

                  {/* Product Name */}
                  <Skeleton className="mt-4 h-5 w-3/4" />

                  {/* Product Description */}
                  <Skeleton className="mt-2 h-4 w-1/2" />

                  {/* Price / Button */}
                  <Skeleton className="mt-5 h-10 w-full rounded-xl" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    );
  }

  //  EMPTY WISHLIST

  if (wishlistItems.length === 0) {
    return (
      <main className="shop-page">
        <div className="mx-auto flex min-h-[70vh] max-w-7xl items-center justify-center px-4 py-10">
          <div className="max-w-md text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-accent text-primary">
              <FaHeart size={30} />
            </div>

            <h1 className="mt-6 text-2xl font-bold text-primary">Your Wishlist is Empty</h1>

            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Save your favorite ProteinBay products here and come back whenever you&apos;re ready.
            </p>

            <Link
              href="/categories"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-gold px-6 text-sm font-semibold text-brand-charcoal"
            >
              Explore Products
              <FaShoppingBag size={13} />
            </Link>
          </div>
        </div>
      </main>
    );
  }

  //  MAIN

  return (
    <main className="shop-page">
      <div className="shop-wrap">
        {/* Header */}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-accent text-primary">
              <FaHeart size={30} />
            </div>

            <div>
              <h1 className="shop-title">My Wishlist</h1>

              <p className="mt-1 text-sm text-muted-foreground">
                {wishlistItems.length} {wishlistItems.length === 1 ? "product" : "products"} saved
                for later
              </p>
            </div>
          </div>
          {normalizedSearch && visibleWishlistItems.length > 0 && (
            <Button type="button" variant="outline" onClick={clearWishlistSearch}>
              Clear search
            </Button>
          )}
        </div>

        {/* Product Grid */}

        {visibleWishlistItems.length === 0 ? (
          <div
            className="mt-8 rounded-2xl border border-brand-border bg-white px-5 py-10 text-center"
            role="status"
            aria-live="polite"
          >
            <h2 className="text-lg font-semibold text-brand-charcoal">
              No wishlisted products found.
            </h2>
            <p className="mt-2 text-sm text-brand-muted">
              Try a different product, sub-product or package search.
            </p>
            <Button type="button" variant="outline" className="mt-5" onClick={clearWishlistSearch}>
              Clear search
            </Button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 2xl:grid-cols-5">
            {visibleWishlistItems.map((wishlistItem) => {
              const selectedVariant =
                wishlistItem.variants.find(
                  (variant) => variant.id === selectedVariants[wishlistItem.id],
                ) ?? wishlistItem.variants[0];
              const displayItem = selectedVariant
                ? {
                    ...wishlistItem,
                    variantId: selectedVariant.id,
                    variantName: formatPackageSize(selectedVariant),
                    price: Number(selectedVariant.price),
                    mrp: Number(selectedVariant.mrp),
                    available: wishlistItem.available && selectedVariant.stock > 0,
                  }
                : wishlistItem;
              const item = displayItem;
              const quantity = cartQuantities[displayItem.variantId] ?? 0;
              const discount =
                displayItem.mrp > displayItem.price
                  ? Math.round(((displayItem.mrp - displayItem.price) / displayItem.mrp) * 100)
                  : 0;

              return (
                <article
                  key={item.id}
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (
                      target.closest("a") ||
                      target.closest("button") ||
                      target.closest("input")
                    ) {
                      return;
                    }

                    try {
                      navigateInternal(router, item.href, window.location.origin);
                    } catch {}
                  }}
                  className="group product-tile pb-product-card h-full cursor-pointer"
                >
                  {/* Image */}

                  <div className="relative aspect-square overflow-hidden bg-brand-cream">
                    <Link href={item.href}>
                      <Image
                        src={item.image}
                        alt={item.name}
                        fill
                        sizes="(min-width:1024px) 25vw, 50vw"
                        className="pb-card-image object-cover"
                      />
                    </Link>

                    {/* Product badge, matching the Categories card treatment */}

                    {item.badges[0] && (
                      <span
                        className={`absolute left-2 top-2 z-10 max-w-[calc(100%-3.75rem)] rounded-lg border px-2.5 py-1.5 text-sm font-semibold leading-tight text-brand-forest ${/^best[ -]?seller$/i.test(item.badges[0]) ? "border-brand-gold/50 bg-brand-cream" : "border-brand-forest/15 bg-white/95"}`}
                      >
                        {String(item.badges[0]).replace(/_/g, " ")}
                      </span>
                    )}

                    {/* Discount */}

                    {discount > 0 && (
                      <span className="absolute bottom-2.5 left-2.5 z-10 rounded-md border border-brand-gold/30 bg-brand-cream px-2 py-1 text-xs font-bold text-brand-forest">
                        {discount}% OFF
                      </span>
                    )}

                    {/* Remove */}

                    <WishlistButton
                      active
                      disabled={removingId === item.id}
                      label={"Remove " + item.name + " from wishlist"}
                      onClick={() => void removeFromWishlist(item.id)}
                      className="absolute right-1 top-1"
                    />
                  </div>

                  {/* Details */}

                  <div className="flex flex-1 flex-col items-start p-3 sm:p-4">
                    <Link href={item.href}>
                      <h2 className="line-clamp-2 text-base font-bold leading-snug sm:text-lg">
                        {item.name}
                      </h2>
                    </Link>

                    <p className="mt-1 min-h-10 line-clamp-2 text-sm leading-5 text-brand-charcoal/85">
                      {item.subtitle}
                    </p>

                    {/* Variant */}

                    <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Package sizes">
                      {item.variants.map((variant) => (
                        <button
                          key={variant.id}
                          type="button"
                          disabled={variant.stock <= 0 || adding !== null}
                          aria-pressed={selectedVariant?.id === variant.id}
                          onClick={() =>
                            setSelectedVariants((current) => ({
                              ...current,
                              [item.id]: variant.id,
                            }))
                          }
                          className={`pb-variant-control min-h-9 rounded-lg border-2 px-2.5 text-xs font-semibold ${selectedVariant?.id === variant.id ? "border-brand-gold bg-brand-cream text-brand-forest" : "border-brand-border bg-white text-brand-charcoal"} disabled:opacity-45`}
                        >
                          {formatPackageSize(variant)}
                        </button>
                      ))}
                    </div>

                    {/* Price */}

                    {displayItem.variantId && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-2">
                        <span className="text-lg font-bold text-primary">₹{item.price}</span>
                        {displayItem.mrp > displayItem.price && (
                          <span className="text-sm text-brand-charcoal/75 line-through">
                            ₹{item.mrp}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Add to Cart */}

                    {quantity > 0 ? (
                      <div className="mt-auto flex h-11 w-full items-center justify-between rounded-xl border border-brand-gold/50 bg-brand-cream px-1">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          disabled={adding === item.id}
                          className="grid size-10 place-items-center text-lg font-bold text-brand-forest"
                          onClick={() => void updateCartQuantity(displayItem, quantity - 1)}
                        >
                          −
                        </button>
                        <span className="min-w-8 text-center text-base font-bold text-brand-charcoal">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          disabled={adding === item.id || quantity >= (selectedVariant?.stock ?? 0)}
                          className="grid size-10 place-items-center text-lg font-bold text-brand-forest"
                          onClick={() => void updateCartQuantity(displayItem, quantity + 1)}
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <Button
                        disabled={!displayItem.available || adding !== null}
                        variant="gold"
                        className="mt-auto h-11 w-full rounded-xl px-1 font-semibold"
                        onClick={() => handleAddToCart(displayItem)}
                      >
                        <FiShoppingCart aria-hidden="true" />
                        {adding === item.id ? "Adding..." : "Add to Cart"}
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
};

export default Wishlist;
