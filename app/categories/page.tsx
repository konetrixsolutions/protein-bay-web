"use client";
import { Checkbox } from "@/components/ui/checkbox";
import Link from "next/link";
import Image from "next/image";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import axios from "axios";
import {
  FiChevronDown,
  FiChevronUp,
  FiHeart,
  FiSearch,
  FiShoppingCart,
  FiSliders,
} from "react-icons/fi";
import { FaLeaf } from "react-icons/fa";
import { toast } from "react-toastify";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
  PaginationEllipsis,
} from "@/components/ui/pagination";
import { Slider } from "radix-ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  collections,
  collectionProducts,
  getCatalogProducts,
  mapProductCards,
  matchesSearchText,
  isUpcoming,
  formatPackageSize,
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
}

type ProductCard = ProductCardData & { name: string; optionCount: number };

interface CartApiItem {
  id?: string;
  quantity?: number | string;
  productVariant?: { id?: string };
  variant?: { id?: string };
  productVariantId?: string;
  variantId?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL;
const FALLBACK_IMAGE = "/images/cookie.jpg";

const CategoriesContent = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<ProductCard[]>([]);

  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [addingCartId, setAddingCartId] = useState<string | null>(null);
  const [addingWishlistId, setAddingWishlistId] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const collection = collections.find(
    ({ key }) => key === searchParams.get("collection"),
  );
  const categoryIdFromUrl = searchParams.get("categoryId");
  const searchQuery = searchParams.get("q")?.trim() ?? "";

  const [wishlistIds, setWishlistIds] = useState<Record<string, string>>({});
  const [cartQuantities, setCartQuantities] = useState<Record<string, number>>(
    {},
  );
  const [cartItemIds, setCartItemIds] = useState<Record<string, string>>({});
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    categoryIdFromUrl ? [categoryIdFromUrl] : [],
  );

  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState(1000);

  const [sortBy, setSortBy] = useState(
    collection?.key === "new" ? "new" : "best-sellers",
  );
  const [showProductFilter, setShowProductFilter] = useState(true);
  const [showPriceFilter, setShowPriceFilter] = useState(true);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const router = useRouter();

  const syncWishlistState = async () => {
    try {
      const response = await axios.get(`${API_URL}/wishlist`, {
        withCredentials: true,
      });

      const entries: Record<string, string> = {};
      for (const item of response.data.data) {
        entries[item.subProductId] = item.id;
      }
      setWishlistIds(entries);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        clearAuthSession();
        setWishlistIds({});
        return;
      }

      setWishlistIds({});
    }
  };

  const syncCartState = async () => {
    try {
      const response = await axios.get(`${API_URL}/cart`, {
        withCredentials: true,
      });

      const cartItems = (response.data?.data?.items ??
        response.data?.data ??
        []) as CartApiItem[];

      const nextQuantities: Record<string, number> = {};
      const nextItemIds: Record<string, string> = {};

      cartItems.forEach((item) => {
        const variantId =
          item?.productVariant?.id ??
          item?.variant?.id ??
          item?.productVariantId ??
          item?.variantId;

        if (!variantId) {
          return;
        }

        const quantity = Number(item?.quantity ?? 1);
        nextQuantities[variantId] = quantity;

        if (item?.id) {
          nextItemIds[variantId] = item.id;
        }
      });

      setCartQuantities(nextQuantities);
      setCartItemIds(nextItemIds);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        clearAuthSession();
        setCartQuantities({});
        setCartItemIds({});
        return;
      }

      setCartQuantities({});
      setCartItemIds({});
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const [categoriesResponse, productsResponse] = await Promise.all([
          axios.get(`${API_URL}/categories`, {
            withCredentials: true,
          }),

          axios.get(`${API_URL}/products`, {
            withCredentials: true,
            params: searchQuery ? { search: searchQuery } : undefined,
          }),
        ]);

        if (await checkAuthSession()) {
          await Promise.all([syncCartState(), syncWishlistState()]);
        }

        const categoryData = categoriesResponse.data?.data ?? [];
        setCategories(Array.isArray(categoryData) ? categoryData : []);

        const catalogProducts = getCatalogProducts(productsResponse.data?.data);
        const normalizedProducts = catalogProducts.flatMap((parent) =>
          mapProductCards([parent])
            .filter((item) => !isUpcoming(item.badges))
            .map((option) => ({
              ...option,
              name: option.displayName,
              optionCount: 1,
            })),
        );

        setProducts(normalizedProducts);
        setCatalogError(null);

        const productPrices = normalizedProducts
          .flatMap((product) =>
            product.variants.map((variant) => Number(variant.price)),
          )
          .filter((price) => Number.isFinite(price) && price >= 0);

        const highestProductPrice =
          productPrices.length > 0
            ? Math.ceil(Math.max(...productPrices) / 100) * 100
            : 1000;

        setMaxPrice(highestProductPrice);
      } catch (error) {
        setProducts([]);
        setCatalogError(
          "Unable to load the product catalogue. Please try again.",
        );

        if (axios.isAxiosError(error)) {
          toast.error(
            error.response?.data?.message ?? "Unable to load products.",
          );
        } else {
          toast.error("Unable to load products.");
        }
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [catalogRetry, searchQuery]);

  const priceLimit = useMemo(() => {
    const prices = products
      .flatMap((product) =>
        product.variants.map((variant) => Number(variant.price)),
      )
      .filter((price) => Number.isFinite(price) && price >= 0);

    if (prices.length === 0) {
      return 1000;
    }

    return Math.max(100, Math.ceil(Math.max(...prices) / 100) * 100);
  }, [products]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};

    /*
     * Counts are calculated from the complete product list.
     * Do not use filteredProducts here because the count would
      change whenever another filter is selected.
     */

    for (const product of products) {
      counts[product.categoryId] = (counts[product.categoryId] ?? 0) + 1;
    }

    return counts;
  }, [products]);

  const filteredProducts = useMemo(() => {
    let result = collection
      ? collectionProducts(products, collection.key)
      : [...products];

    if (searchQuery) {
      result = result.filter((product) => matchesSearchText([
        product.productName,
        product.subProductName,
        product.description,
        product.categoryName,
        ...product.badges,
        ...product.variants.flatMap((variant) => [variant.name, variant.sku ?? ""]),
      ], searchQuery));
    }

    /*
      CATEGORY FILTER
      A product belongs to a category when:
      product.categoryId === category.id
      Multiple selected categories work as OR:
      Bonda + Cookie
      means:
      show Bonda products OR Cookie products.
     */

    if (selectedCategories.length > 0) {
      result = result.filter(
        (product) =>
          product.categoryId !== undefined &&
          selectedCategories.includes(product.categoryId),
      );
    }

    result = result.filter((product) =>
      product.variants.some((variant) => {
        const price = Number(variant.price);
        return price >= minPrice && price <= maxPrice;
      }),
    );

    switch (sortBy) {
      case "price-high":
        result.sort(
          (a, b) =>
            Math.max(...b.variants.map((variant) => Number(variant.price))) -
            Math.max(...a.variants.map((variant) => Number(variant.price))),
        );
        break;

      case "price-low":
        result.sort(
          (a, b) =>
            Math.min(...a.variants.map((variant) => Number(variant.price))) -
            Math.min(...b.variants.map((variant) => Number(variant.price))),
        );
        break;

      case "new":
        if (collection?.key === "new") break;
        result.sort(
          (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
        );
        break;

      case "best-sellers":
      default:
        result.sort((a, b) => b.reviewCount - a.reviewCount);
        break;
    }

    return result;
  }, [collection, products, selectedCategories, minPrice, maxPrice, sortBy, searchQuery]);

  const heading =
    selectedCategories.length > 1
      ? "Selected Categories"
      : (categories.find((category) => category.id === selectedCategories[0])
          ?.name ??
        collection?.title ??
        "All Categories");

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(4);
  const measureGrid = useCallback(
    (grid: HTMLDivElement | null) => {
      if (!grid) return;
      // auto-fill retains the empty columns on a partially filled last page.
      const observer = new ResizeObserver(() => {
        const columns =
          getComputedStyle(grid).gridTemplateColumns.split(" ").length;
        const size = columns * 2;
        if (size !== pageSize) {
          setPageSize(size);
          setCurrentPage(1);
        }
      });
      observer.observe(grid);
      return () => observer.disconnect();
    },
    [pageSize],
  );

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));

  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, currentPage, pageSize]);

  const getPageNumbers = () => {
    const pages: number[] = [];

    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
      return pages;
    }

    pages.push(1);

    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);

    if (start > 2) {
      // gap after first
    }

    for (let i = start; i <= end; i++) pages.push(i);

    if (end < totalPages - 1) {
      // gap before last
    }
    pages.push(totalPages);
    return pages;
  };

  const toggleCategory = (categoryId: string) => {
    setCurrentPage(1);
    setSelectedCategories((current) => {
      if (current.includes(categoryId)) {
        return current.filter((id) => id !== categoryId);
      }
      return [...current, categoryId];
    });
  };

  const clearFilters = () => {
    setCurrentPage(1);
    setSelectedCategories([]);
    setMinPrice(0);
    setMaxPrice(priceLimit);
  };

  const updateCartQuantity = async (
    product: ProductCard,
    nextQuantity: number,
    mode: "add" | "set" = "set",
  ) => {
    if (!product.variantId) {
      toast.error("Please choose another package.");
      return;
    }

    if (nextQuantity > product.stock) {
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
      setAddingCartId(product.id);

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
      try {
        window.dispatchEvent(new Event("cartUpdated"));
      } catch {}

      if (nextQuantity > 0) {
        toast.success(`${product.name} quantity updated.`);
      }
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        redirectToLogin(router, action);
        return;
      }
      toast.error("Unable to update cart quantity.");
    } finally {
      setAddingCartId(null);
    }
  };

  const handleAddToCart = async (product: ProductCard) => {
    if (!product.variantId || !product.isAvailable) {
      toast.error("Please choose another package.");
      return;
    }

    const currentQuantity = cartQuantities[product.variantId] ?? 0;
    await updateCartQuantity(product, currentQuantity + 1, "add");
  };

  const handleAddToWishlist = async (product: ProductCard) => {

    if (addingWishlistId === product.id) {
      return;
    }

    const subProductId = product.subProductId;
    const savedId = wishlistIds[subProductId];

    const action = {
      kind: "wishlist" as const,
      subProductId,
      returnTo: currentReturnPath(),
    };

    if (
      savedId
        ? !(await requireAuthentication(router, {
            kind: "navigate",
            returnTo: "/wishlist",
          }))
        : !(await requireAuthentication(router, action))
    )
      return;

    try {
      setAddingWishlistId(product.id);
      if (savedId) {
        await axios.delete(`${API_URL}/wishlist/${savedId}`, {
          withCredentials: true,
        });
        setWishlistIds((current) => {
          const next = { ...current };
          delete next[subProductId];
          return next;
        });
        window.dispatchEvent(new Event("wishlistRemoved"));
        toast.success(`${product.name} removed from wishlist.`);
      } else {
        const response = await axios.post(
          `${API_URL}/wishlist`,
          { subProductId },
          { withCredentials: true },
        );
        setWishlistIds((current) => ({
          ...current,
          [subProductId]: response.data.data.id,
        }));
        window.dispatchEvent(new Event("wishlistAdded"));
        toast.success(`${product.name} added to wishlist.`);
      }
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) {
          redirectToLogin(
            router,
            savedId ? { kind: "navigate", returnTo: "/wishlist" } : action,
          );
          return;
        }

        toast.error(
          error.response?.data?.message ?? "Unable to update wishlist.",
        );
      } else {
        toast.error("Unable to update wishlist.");
      }
    } finally {
      setAddingWishlistId(null);
    }
  };

  if (loading) {
    return (
      <main className="shop-page">
        <div className="shop-wrap">
          <div>
            <div className="grid gap-6 lg:grid-cols-4">
              <Skeleton className="hidden h-[620px] rounded-2xl lg:block" />

              <div className="grid gap-5 grid-cols-2 sm:grid-cols-3 lg:col-span-3 xl:grid-cols-4 2xl:grid-cols-5">
                {Array.from({ length: 8 }).map((_, index) => (
                  <div
                    key={index}
                    className="rounded-2xl border border-brand-border bg-white p-3"
                  >
                    <Skeleton className="aspect-square rounded-xl" />

                    <Skeleton className="mt-4 h-5 rounded" />

                    <Skeleton className="mt-2 h-4 w-2/3 rounded" />

                    <Skeleton className="mt-5 h-10 rounded-xl" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }
  return (
    <main className="shop-page">
      <div className="shop-wrap w-[min(148rem,100%_-_2_*_clamp(1rem,3.25vw,6rem))]">
        <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)]">
          {/* DESKTOP SIDEBAR */}

          <aside className="hidden lg:block">
            <FilterSidebar
              categories={categories}
              categoryCounts={categoryCounts}
              selectedCategories={selectedCategories}
              toggleCategory={toggleCategory}
              showProductFilter={showProductFilter}
              setShowProductFilter={setShowProductFilter}
              showPriceFilter={showPriceFilter}
              setShowPriceFilter={setShowPriceFilter}
              minPrice={minPrice}
              maxPrice={maxPrice}
              priceLimit={priceLimit}
              setMinPrice={setMinPrice}
              setMaxPrice={setMaxPrice}
              clearFilters={clearFilters}
              setCurrentPage={setCurrentPage}
            />
          </aside>

          <section className="min-w-0">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <h1 className="shop-title">{heading}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selectedCategories.length
                    ? "Explore products in your selection."
                    : "Discover healthy products tailored to your goals."}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 xl:justify-end">
                <p
                  aria-live="polite"
                  className="text-base font-medium text-brand-charcoal"
                >
                  Showing{" "}
                  <strong className="tabular-nums">
                    {filteredProducts.length}
                  </strong>{" "}
                  {filteredProducts.length === 1 ? "product" : "products"}
                </p>
                <Button
                  variant="outline"
                  onClick={() => setShowMobileFilters(true)}
                  className="h-11 rounded-xl bg-white lg:hidden"
                >
                  <FiSliders size={17} /> Filters
                </Button>
                <div className="flex w-full items-center gap-3 sm:w-auto">
                  <span className="shrink-0 text-base font-semibold text-brand-charcoal">
                    Sort by
                  </span>
                  <Select
                    value={sortBy}
                    onValueChange={(value) => {
                      setCurrentPage(1);
                      setSortBy(value);
                    }}
                  >
                    <SelectTrigger
                      aria-label="Sort products"
                      className="w-full rounded-xl border-brand-border bg-white px-4 font-medium text-brand-charcoal shadow-sm data-[size=default]:h-11 sm:w-56"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent
                      position="popper"
                      sideOffset={6}
                      className="w-[var(--radix-select-trigger-width)] rounded-xl border border-brand-border bg-white p-1 text-brand-charcoal"
                    >
                      {[
                        ["best-sellers", "Best Sellers"],
                        ["price-high", "Price: High to Low"],
                        ["price-low", "Price: Low to High"],
                        ["new", "New Arrivals"],
                      ].map(([value, label]) => (
                        <SelectItem
                          key={value}
                          value={value}
                          className="min-h-11 cursor-pointer rounded-lg pl-3"
                        >
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* Products */}

            {catalogError ? (
              <div
                className="mt-8 rounded-2xl border border-dashed border-brand-border bg-white px-6 py-12 text-center"
                role="alert"
              >
                <h3 className="text-lg font-bold text-brand-charcoal">
                  Products could not be loaded
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {catalogError}
                </p>
                <Button
                  className="mt-5"
                  onClick={() => setCatalogRetry((current) => current + 1)}
                >
                  Try again
                </Button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-brand-border bg-white px-6 py-16 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent">
                  <FiSearch size={23} className="text-primary" />
                </div>

                <h3 className="mt-4 text-lg font-bold text-brand-charcoal">
                  No products found
                </h3>

                <p className="mt-1 text-sm text-muted-foreground">
                  Try changing your search or filters.
                </p>

                <Button
                  onClick={clearFilters}
                  className="mt-5  px-5 py-2.5 text-sm font-semibold text-white"
                >
                  Clear Filters
                </Button>
              </div>
            ) : (
              <div
                ref={measureGrid}
                className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-[repeat(auto-fill,minmax(12.75rem,1fr))]"
              >
                {paginatedProducts.map((product) => (
                  <ProductCardView
                    key={product.id}
                    product={product}
                    adding={addingCartId === product.id}
                    wishlistAdding={addingWishlistId === product.id}
                    wishlisted={
                      Boolean(wishlistIds[product.subProductId])
                    }
                    quantities={cartQuantities}
                    onAddToCart={(selected) => handleAddToCart(selected)}
                    onAddToWishlist={(selected) => handleAddToWishlist(selected)}
                    onUpdateQuantity={(selected, nextQuantity) =>
                      updateCartQuantity(selected, nextQuantity)
                    }
                  />
                ))}
              </div>
            )}
          </section>
        </div>

        {/* pagination */}
        {totalPages > 1 && (
          <div className="mt-6 flex items-center justify-center">
            <Pagination>
              <PaginationContent className="flex-wrap justify-center gap-1 sm:gap-2">
                <PaginationItem>
                  <PaginationPrevious
                    href="#"
                    aria-disabled={currentPage === 1}
                    tabIndex={currentPage === 1 ? -1 : 0}
                    className="aria-disabled:pointer-events-none aria-disabled:opacity-40"
                    onClick={(event) => {
                      event.preventDefault();
                      setCurrentPage((p) => Math.max(1, p - 1));
                    }}
                  />
                </PaginationItem>

                {(() => {
                  const pages = getPageNumbers();
                  const nodes: React.ReactNode[] = [];

                  for (let i = 0; i < pages.length; i++) {
                    const page = pages[i];

                    if (i > 0 && page - pages[i - 1] > 1) {
                      nodes.push(
                        <PaginationItem key={`e-${i}`}>
                          <PaginationEllipsis />
                        </PaginationItem>,
                      );
                    }

                    nodes.push(
                      <PaginationItem key={`p-${page}`}>
                        <PaginationLink
                          href="#"
                          isActive={page === currentPage}
                          onClick={(event) => {
                            event.preventDefault();
                            setCurrentPage(page);
                          }}
                        >
                          {String(page)}
                        </PaginationLink>
                      </PaginationItem>,
                    );
                  }

                  return nodes;
                })()}

                <PaginationItem>
                  <PaginationNext
                    href="#"
                    aria-disabled={currentPage === totalPages}
                    tabIndex={currentPage === totalPages ? -1 : 0}
                    className="aria-disabled:pointer-events-none aria-disabled:opacity-40"
                    onClick={(event) => {
                      event.preventDefault();
                      setCurrentPage((p) => Math.min(totalPages, p + 1));
                    }}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        )}
      </div>

      {/*
          MOBILE FILTER DRAWER
       */}

      <Sheet open={showMobileFilters} onOpenChange={setShowMobileFilters}>
        <SheetContent
          side="bottom"
          aria-describedby={undefined}
          className="max-h-[90dvh] overflow-auto rounded-t-2xl bg-brand-cream p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        >
          <SheetTitle>Filters</SheetTitle>
          <FilterSidebar
            categories={categories}
            categoryCounts={categoryCounts}
            selectedCategories={selectedCategories}
            toggleCategory={toggleCategory}
            showProductFilter={showProductFilter}
            setShowProductFilter={setShowProductFilter}
            showPriceFilter={showPriceFilter}
            setShowPriceFilter={setShowPriceFilter}
            minPrice={minPrice}
            maxPrice={maxPrice}
            priceLimit={priceLimit}
            setMinPrice={setMinPrice}
            setMaxPrice={setMaxPrice}
            clearFilters={clearFilters}
            setCurrentPage={setCurrentPage}
          />

          <Button
            onClick={() => setShowMobileFilters(false)}
            variant="gold"
            className="mt-5 h-12 w-full  text-sm font-semibold "
          >
            Apply Filters
          </Button>
        </SheetContent>
      </Sheet>
    </main>
  );
};

export default function Categories() {
  return (
    <Suspense fallback={null}>
      <CategoriesContent />
    </Suspense>
  );
}

interface FilterSidebarProps {
  categories: Category[];
  categoryCounts: Record<string, number>;
  selectedCategories: string[];
  toggleCategory: (id: string) => void;
  showProductFilter: boolean;
  setShowProductFilter: (value: boolean) => void;
  showPriceFilter: boolean;
  setShowPriceFilter: (value: boolean) => void;
  minPrice: number;
  maxPrice: number;
  priceLimit: number;
  setMinPrice: (value: number) => void;
  setMaxPrice: (value: number) => void;
  setCurrentPage: (page: number) => void;
  clearFilters: () => void;
}

const FilterSidebar = ({
  categories,
  categoryCounts,
  selectedCategories,
  toggleCategory,
  showProductFilter,
  setShowProductFilter,
  showPriceFilter,
  setShowPriceFilter,
  minPrice,
  maxPrice,
  priceLimit,
  setMinPrice,
  setMaxPrice,
  setCurrentPage,
  clearFilters,
}: FilterSidebarProps) => {
  return (
    <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
      {/* Header */}

      <div className="hidden items-center gap-3 border-b border-brand-border pb-4 lg:flex">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent">
          <FiSliders size={17} className="text-primary" />
        </div>

        <h2 className="font-bold text-brand-charcoal">Filters</h2>
      </div>

      {/* Product Type */}

      <div className="mt-5">
        <Button
          onClick={() => setShowProductFilter(!showProductFilter)}
          variant="ghost"
          aria-expanded={showProductFilter}
          className="flex w-full items-center justify-between text-sm font-bold "
        >
          Product Type
          {showProductFilter ? (
            <FiChevronUp size={17} />
          ) : (
            <FiChevronDown size={17} />
          )}
        </Button>

        {showProductFilter && (
          <div className="shop-enter mt-4 lg:max-h-72 lg:overflow-y-auto pr-1">
            {categories.map((category) => {
              const checked = selectedCategories.includes(category.id);

              return (
                <label
                  key={category.id}
                  className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => toggleCategory(category.id)}
                    className="h-4 w-4 rounded border-brand-border"
                  />

                  <span className="flex-1">{category.name}</span>

                  <span className="text-xs text-muted-foreground">
                    ({categoryCounts[category.id] ?? 0})
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Divider */}

      <div className="my-5 border-t border-brand-border" />

      {/* Price */}

      <div>
        <Button
          onClick={() => setShowPriceFilter(!showPriceFilter)}
          variant="ghost"
          aria-expanded={showPriceFilter}
          className="flex w-full items-center justify-between text-sm font-bold"
        >
          Price Range
          {showPriceFilter ? (
            <FiChevronUp size={17} />
          ) : (
            <FiChevronDown size={17} />
          )}
        </Button>

        {showPriceFilter && (
          <div className="shop-enter mt-4">
            <div className="flex justify-between text-sm font-semibold tabular-nums text-brand-forest">
              <span>₹{minPrice}</span>
              <span>₹{maxPrice}</span>
            </div>
            <Slider.Root
              className="relative mx-2 flex h-11 touch-none select-none items-center"
              max={priceLimit}
              step={10}
              value={[minPrice, maxPrice]}
              onValueChange={([min, max]) => {
                setCurrentPage(1);
                setMinPrice(min);
                setMaxPrice(max);
              }}
            >
              <Slider.Track className="relative h-1.5 grow rounded-full bg-brand-border">
                <Slider.Range className="absolute h-full rounded-full bg-brand-forest" />
              </Slider.Track>
              {["Minimum price", "Maximum price"].map((label, index) => (
                <Slider.Thumb
                  key={label}
                  aria-label={label}
                  aria-valuetext={"₹" + (index ? maxPrice : minPrice)}
                  className="relative block size-5 cursor-grab rounded-full border-2 border-brand-forest bg-white shadow-sm after:absolute after:-inset-3 active:cursor-grabbing"
                />
              ))}
            </Slider.Root>
          </div>
        )}
      </div>

      {/* Buttons */}

      <div className="mt-6 space-y-2.5">
        <Button
          onClick={clearFilters}
          variant="outline"
          className="h-10 w-full  text-sm font-semibold text-primary transition-all "
        >
          Clear All
        </Button>

        {/* <Button

          className="h-10 w-full rounded-xl  lg:block hidden bg-primary text-sm font-semibold text-white transition-all"
        >
          Apply Filters
        </Button> */}
      </div>

      {/* Trust card */}

      <div className="mt-5 rounded-xl bg-brand-cream p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent">
            <FaLeaf className="text-primary" size={19} />
          </div>

          <p className="text-xs leading-5 text-muted-foreground">
            All our products are made with{" "}
            <span className="font-bold text-primary">natural ingredients</span>{" "}
            and no preservatives.
          </p>
        </div>
      </div>
    </div>
  );
};

/*
 PRODUCT CARD
*/

interface ProductCardViewProps {
  product: ProductCard;
  adding: boolean;
  wishlistAdding: boolean;
  wishlisted: boolean;
  quantities: Record<string, number>;
  onAddToCart: (product: ProductCard) => void;
  onAddToWishlist: (product: ProductCard) => void;
  onUpdateQuantity: (product: ProductCard, nextQuantity: number) => void;
}

const ProductCardView = ({
  product: baseProduct,
  adding,
  wishlistAdding,
  wishlisted,
  quantities,
  onAddToCart,
  onAddToWishlist,
  onUpdateQuantity,
}: ProductCardViewProps) => {
  const [selectedVariantId, setSelectedVariantId] = useState(baseProduct.variantId ?? baseProduct.variants[0]?.id ?? "");
  const selectedVariant = baseProduct.variants.find((variant) => variant.id === selectedVariantId) ?? baseProduct.variants[0];
  const selectedProduct = selectedVariant
    ? { ...baseProduct, variantId: selectedVariant.id, variantName: selectedVariant.name, packageSizeLabel: formatPackageSize(selectedVariant), price: Number(selectedVariant.price), mrp: Number(selectedVariant.mrp), stock: selectedVariant.stock, isAvailable: selectedVariant.stock > 0 }
    : baseProduct;
  const product = selectedProduct;
  const quantity = selectedVariant ? quantities[selectedVariant.id] ?? 0 : 0;
  const href = `/products/${baseProduct.productId}?subProductId=${baseProduct.subProductId}`;
  const discount =
    selectedProduct.mrp > selectedProduct.price
      ? Math.round(((selectedProduct.mrp - selectedProduct.price) / selectedProduct.mrp) * 100)
      : 0;

  return (
    <article className="group product-tile pb-product-card relative">
      {/* Image */}

      <div className="relative aspect-square overflow-hidden bg-brand-cream">
        {/* Badge */}

        {product.badge && (
          <span
            className={`absolute left-2 top-2 z-10 max-w-[calc(100%-3.75rem)] rounded-lg border px-2.5 py-1.5 text-sm font-semibold leading-tight text-brand-forest ${/^best[ -]?seller$/i.test(product.badge) ? "border-brand-gold/50 bg-brand-cream" : "border-brand-forest/15 bg-white/95"}`}
          >
            {String(product.badge).replace(/_/g, " ")}
          </span>
        )}

        {/* Discount */}

        {discount > 0 && (
          <span className="absolute bottom-2.5 left-2.5 z-10 rounded-md border border-brand-gold/30 bg-brand-cream px-2 py-1 text-xs font-bold text-brand-forest">
            {discount}% OFF
          </span>
        )}

        {/* Wishlist */}

        <button
          type="button"
          aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
          aria-pressed={wishlisted}
          onClick={() => onAddToWishlist(selectedProduct)}
          disabled={wishlistAdding}
          className="pb-wishlist-button absolute right-1.5 top-1.5 z-10 grid size-11 place-items-center rounded-full border border-brand-forest/15 bg-white text-brand-forest shadow-sm motion-safe:transition disabled:cursor-wait"
        >
          <FiHeart
            size={21}
            aria-hidden
            className={
              wishlisted
                ? "fill-current"
                : wishlistAdding
                  ? "motion-safe:animate-pulse"
                  : ""
            }
          />
        </button>

        {/* Product Image */}

        <Image
          unoptimized
          fill
          src={product.image}
          alt={product.name}
          className="pb-card-image h-full w-full object-cover"
          onError={(e) => {
            const img = e.currentTarget;

            if (img.dataset.fallback === "true") {
              return;
            }

            img.dataset.fallback = "true";
            img.src = FALLBACK_IMAGE;
          }}
        />
      </div>

      {/* Content */}

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h3 className="text-base font-bold leading-snug sm:text-lg">
          <Link
            className="line-clamp-2"
            href={href}
          >
            {product.name}
          </Link>
        </h3>

        <p className="mt-1 mb-auto min-h-10 line-clamp-2 text-sm leading-5 text-brand-charcoal/85">
          {product.description}
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Package sizes">
          {product.variants.map((variant) => (
            <button
              key={variant.id}
              type="button"
              disabled={variant.stock <= 0 || adding}
              aria-pressed={selectedVariant?.id === variant.id}
              onClick={() => setSelectedVariantId(variant.id)}
              className={`pb-variant-control min-h-9 rounded-lg border-2 px-2.5 text-xs font-semibold ${selectedVariant?.id === variant.id ? "border-brand-gold bg-brand-cream text-brand-forest" : "border-brand-border bg-white text-brand-charcoal"} disabled:cursor-not-allowed disabled:opacity-45`}
            >
              {formatPackageSize(variant)}
            </button>
          ))}
        </div>

        {/* Rating */}

        {product.reviewCount > 0 && product.rating > 0 && (
          <p className="mt-2 text-sm font-medium">
            <span aria-hidden className="text-brand-gold">★</span>{" "}
            {product.rating.toFixed(1)} ({product.reviewCount})
          </p>
        )}

        {/* Price */}

        <div className="mt-2 flex flex-wrap items-center gap-x-2">
          <span className="text-lg font-bold text-brand-charcoal">
            ₹{product.price}
          </span>

          {product.mrp > product.price && (
            <span className="text-sm text-brand-charcoal/75 line-through">
              ₹{product.mrp}
            </span>
          )}
        </div>

        <p className="mt-1 text-sm font-medium leading-5 text-brand-charcoal/85">
          {selectedProduct.packageSizeLabel}
        </p>

        {/* Buttons */}

        <div className="relative mt-3 flex">
          {quantity > 0 ? (
            <div className="flex h-11 flex-1 items-center justify-between rounded-xl border border-brand-gold/50 bg-brand-cream px-1">
              <button
                type="button"
                onClick={() => onUpdateQuantity(selectedProduct, Math.max(0, quantity - 1))}
                disabled={adding}
                className="flex size-10 items-center justify-center rounded-md text-lg font-bold text-brand-forest transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="Decrease quantity"
              >
                −
              </button>

              <span className="min-w-8 text-center text-base font-bold text-brand-charcoal">
                {quantity}
              </span>

              <button
                type="button"
                onClick={() => onUpdateQuantity(selectedProduct, quantity + 1)}
                disabled={
                  adding || !selectedProduct.isAvailable || quantity >= selectedProduct.stock
                }
                className="flex size-10 items-center justify-center rounded-md text-lg font-bold text-brand-forest transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="Increase quantity"
              >
                +
              </button>
            </div>
          ) : (
            <Button
              onClick={() => onAddToCart(selectedProduct)}
              disabled={adding || !selectedProduct.isAvailable}
              variant="gold"
              className="h-11 w-full rounded-xl px-1 font-semibold"
            >
              {adding ? (
                "Adding..."
              ) : (
                <>
                  <FiShoppingCart aria-hidden="true" /> Add to Cart
                </>
              )}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
};
