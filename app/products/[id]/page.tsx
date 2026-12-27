"use client";
import Image from "next/image";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import axios from "axios";
import { toast } from "react-toastify";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Banknote,
  ChartColumn,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  Heart,
  Leaf,
  ListOrdered,
  Minus,
  Package,
  Plus,
  ShoppingCart,
  Star,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  formatPackageSize,
  formatProductDisplayName,
  getAvailableVariant,
  getCatalogProducts,
  isUpcoming,
  mapProductCards,
  type CatalogProduct,
  type CatalogSubProduct,

} from "@/lib/catalog";
import {
  clearAuthSession,
  checkAuthSession,
  currentReturnPath,
  redirectToLogin,
  requireAuthentication,
} from "@/lib/authSession";

type Product = CatalogProduct;

function firstPackage(option?: CatalogSubProduct) {
  return getAvailableVariant(option?.productVariants.filter((variant) => variant.isActive) ?? [])?.id ?? "";
}
type RelatedProduct = Pick<CatalogProduct, "id" | "name"> & {
  image: string;
  description: string;
  price: number;
  mrp: number;
};

function recommendations(products: CatalogProduct[], current: CatalogProduct) {
  const parents = new Map<string, RelatedProduct>();
  const cards = mapProductCards(products).sort(
    (a, b) => Number(b.categoryId === current.categoryId) - Number(a.categoryId === current.categoryId),
  );

  for (const card of cards) {
    if (card.productId === current.id || !card.isAvailable || isUpcoming(card.badges)) continue;
    const existing = parents.get(card.productId);
    if (existing && existing.price <= card.price) continue;
    parents.set(card.productId, {
      id: card.productId,
      name: card.productName,
      image: card.imageUrls[0] ?? existing?.image ?? FALLBACK_IMAGE,
      description: card.description || card.categoryName,
      price: card.price,
      mrp: card.mrp,
    });
  }
  return Array.from(parents.values()).slice(0, 4);
}

const getTextList = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value])
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item && item !== "null");
const FALLBACK_IMAGE = "/images/cookie.jpg";
const API_URL = process.env.NEXT_PUBLIC_API_URL;
const ProductView = () => {
  const params = useParams();
  const router = useRouter();

  const searchParams = useSearchParams();
  const subProductIdFromUrl = searchParams?.get("subProductId") ?? undefined;

  const productId = params?.id as string;

  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<RelatedProduct[]>([]);
  const [productError, setProductError] = useState<string | null>(null);
  const [productRetry, setProductRetry] = useState(0);
  const [selectedSubProductId, setSelectedSubProductId] = useState("");

  const [loading, setLoading] = useState(true);

  const [selectedImage, setSelectedImage] = useState(0);

  const [selectedVariantId, setSelectedVariantId] = useState<string>("");

  const [quantity, setQuantity] = useState(1);

  const [addingCart, setAddingCart] = useState(false);

  const [buyingNow, setBuyingNow] = useState(false);

  const [addingWishlist, setAddingWishlist] = useState(false);

  const [saved, setSaved] = useState<Record<string, string>>({});
  const wishlistId = saved[selectedSubProductId];
  const isWishlisted = Boolean(wishlistId);

  useEffect(() => {

    let active = true;

    const fetchWishlistState = async () => {
      try {
        if (!(await checkAuthSession())) {
          return;
        }

        const response = await axios.get(`${API_URL}/wishlist`, {
          withCredentials: true,
        });

        const rows: { id: string; subProductId: string }[] = response.data.data;
        if (active) setSaved(Object.fromEntries(rows.map(row => [row.subProductId, row.id])));
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          clearAuthSession();
        }
      }
    };

    fetchWishlistState();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        setLoading(true);

        const productResponse = await axios.get(
          `${API_URL}/products/${encodeURIComponent(productId)}`,
          {
            withCredentials: true,
          },
        );
        const productData = productResponse.data?.data as Product | undefined;
        if (!productData?.id) throw new Error("Product not found");

        setProduct(productData);
        const activeSubProducts = productData.subProducts.filter(
          (item) => item.isActive,
        );
        const selectedSubProduct = activeSubProducts.find(
          (item) => item.id === subProductIdFromUrl,
        ) ?? activeSubProducts[0];
        setSelectedSubProductId(selectedSubProduct?.id ?? "");
        setSelectedVariantId(firstPackage(selectedSubProduct));
        setQuantity(1);

        setSelectedImage(0);
        setProductError(null);

        try {
          const relatedResponse = await axios.get(`${API_URL}/products`, {
            withCredentials: true,
          });
          setRelatedProducts(
            recommendations(getCatalogProducts(relatedResponse.data?.data), productData),
          );
        } catch {
          setRelatedProducts([]);
        }
      } catch (error) {
        setProduct(null);
        setRelatedProducts([]);
        setProductError(
          axios.isAxiosError(error) && error.response?.status === 404
            ? "This product could not be found."
            : error instanceof Error && error.message === "Product not found"
              ? error.message
              : "Unable to load product details. Please try again.",
        );

        if (axios.isAxiosError(error)) {
          toast.error(
            error.response?.data?.message ?? "Unable to load product details.",
          );
        } else if (error instanceof Error) {
          toast.error(error.message);
        } else {
          toast.error("Unable to load product details.");
        }
      } finally {
        setLoading(false);
      }
    };

    if (productId) {
      fetchProduct();
    }
  }, [productId, subProductIdFromUrl, productRetry]);

  const activeSubProducts = useMemo(
    () => product?.subProducts.filter((item) => item.isActive) ?? [],
    [product],
  );

  const selectedSubProduct = useMemo(
    () =>
      activeSubProducts.find((item) => item.id === selectedSubProductId) ??
      null,
    [activeSubProducts, selectedSubProductId],
  );

  const variants = useMemo(() => {
    return (
      selectedSubProduct?.productVariants.filter(
        (variant) => variant.isActive,
      ) ?? []
    );
  }, [selectedSubProduct]);

  const selectedVariant = useMemo(() => {
    return variants.find((variant) => variant.id === selectedVariantId) ?? null;
  }, [variants, selectedVariantId]);

  const images = useMemo(() => {
    const preview =
      selectedSubProduct ??
      activeSubProducts.find((option) =>
        getTextList(option.imageUrls).some((url) => url.trim()),
      );
    const validImages = getTextList(preview?.imageUrls).filter((image) =>
      image.trim(),
    );

    if (validImages.length === 0) {
      return [FALLBACK_IMAGE];
    }

    return validImages;
  }, [selectedSubProduct, activeSubProducts]);

  const currentPrice = Number(selectedVariant?.price ?? 0);

  const currentMrp = Number(selectedVariant?.mrp ?? currentPrice);

  const discount =
    currentMrp > currentPrice
      ? Math.round(((currentMrp - currentPrice) / currentMrp) * 100)
      : 0;

  const totalPrice = currentPrice * quantity;

  const rating = Number(selectedSubProduct?.rating ?? 0);

  const reviewCount = Number(selectedSubProduct?.reviewCount ?? 0);

  const handleQuantityDecrease = () => {
    setQuantity((current) => Math.max(1, current - 1));
  };

  const handleQuantityIncrease = () => {
    setQuantity((current) => current + 1);
  };

  const handleAddToCart = async () => {
    if (!selectedVariant?.id || selectedVariant.stock <= 0) {
      toast.error("Please select a product variant.");
      return;
    }
    if (quantity > selectedVariant.stock) {
      toast.error("Please try a smaller quantity.");
      return;
    }

    const action = {
      kind: "cart" as const,
      productVariantId: selectedVariant.id,
      quantity,
      mode: "add" as const,
      returnTo: currentReturnPath(),
    };

    if (!(await requireAuthentication(router, action))) {
      return;
    }

    try {
      setAddingCart(true);

      await axios.post(
        `${API_URL}/cart/items`,
        {
          productVariantId: selectedVariant.id,
          quantity,
        },
        {
          withCredentials: true,
        },
      );

      toast.success("Product added to cart.");

      // Notify other parts of the app (Navbar) to refresh cart count
      try {
        window.dispatchEvent(new Event("cartUpdated"));
      } catch {
        // no-op in non-browser environments
      }
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        redirectToLogin(router, action);
        return;
      }
      toast.error("Unable to add product to cart.");
    } finally {
      setAddingCart(false);
    }
  };

  const handleBuyNow = async () => {
    if (!selectedVariant?.id || selectedVariant.stock <= 0) {
      toast.error("Please select a product variant.");
      return;
    }
    if (quantity > selectedVariant.stock) {
      toast.error("Please try a smaller quantity.");
      return;
    }

    const action = {
      kind: "cart" as const,
      productVariantId: selectedVariant.id,
      quantity,
      mode: "add" as const,
      returnTo: "/cart",
    };

    if (!(await requireAuthentication(router, action))) {
      return;
    }

    try {
      setBuyingNow(true);

      await axios.post(
        `${API_URL}/cart/items`,
        {
          productVariantId: selectedVariant.id,
          quantity,
        },
        {
          withCredentials: true,
        },
      );

      // Notify other parts of the app (Navbar) to refresh cart count
      try {
        window.dispatchEvent(new Event("cartUpdated"));
      } catch {
        // no-op in non-browser environments
      }

      router.push("/cart");
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        redirectToLogin(router, action);
        return;
      }
      toast.error("Unable to proceed with purchase.");
    } finally {
      setBuyingNow(false);
    }
  };

  const handleWishlist = async () => {
    if (!selectedSubProduct || addingWishlist) return;

    const action = {
      kind: "wishlist" as const,
      subProductId: selectedSubProduct.id,
      returnTo: currentReturnPath(),
    };

    if (!(await requireAuthentication(router, action))) {
      return;
    }

    try {
      setAddingWishlist(true);

      const key = selectedSubProduct.id;
      if (wishlistId) {
        await axios.delete(`${API_URL}/wishlist/${wishlistId}`, { withCredentials: true });
        setSaved(previous => {
          const next = { ...previous };
          delete next[key];
          return next;
        });
      } else {
        const response = await axios.post(`${API_URL}/wishlist`, { subProductId: key }, { withCredentials: true });
        setSaved(previous => ({ ...previous, [key]: response.data.data.id }));
      }
      window.dispatchEvent(new Event("wishlistAdded"));
      toast.success(wishlistId ? "Removed from wishlist." : "Added to wishlist.");
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) {
          redirectToLogin(router, action);
          return;
        }

        toast.error(
          error.response?.data?.message ?? "Unable to update wishlist.",
        );
      } else {
        toast.error("Unable to update wishlist.");
      }
    } finally {
      setAddingWishlist(false);
    }
  };

  if (loading) {
    return <ProductPageSkeleton />;
  }

  if (!product) {
    return (
      <main className="shop-page">
        <div className="mx-auto flex min-h-[60vh] max-w-7xl items-center justify-center px-4">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-primary">
              {productError ?? "Product not found"}
            </h1>

            <Button
              onClick={() => setProductRetry((current) => current + 1)}
              variant="primary"
              className="mt-5"
            >
              Try Again
            </Button>

            <Button
              onClick={() => router.back()}
              variant="primary"
              className="mt-2"
            >
              Go Back
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const busy = addingCart || buyingNow || addingWishlist;
  const wishlistLabel = isWishlisted ? "Remove from wishlist" : "Add to wishlist";
  const subtitle = selectedSubProduct?.shortDescription?.trim();
  const choice =
    "pb-variant-control min-h-12 min-w-0 rounded-xl border border-brand-border bg-white p-3 text-left text-brand-charcoal aria-pressed:bg-brand-gold/10 aria-pressed:border-brand-gold";
  const fallback = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget;
    if (image.getAttribute("src") !== FALLBACK_IMAGE)
      image.src = FALLBACK_IMAGE;
  };
  return (
    <main className="shop-page">
      <div className="shop-wrap product-width pb-6">
        <section className="grid items-start gap-6 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12">
          <div className="min-w-0 md:sticky md:top-6">
            <div
              className="group pb-detail-frame relative mx-auto aspect-[5/4] max-h-[min(68vh,46rem)] w-full overflow-hidden rounded-3xl border border-brand-border bg-white shadow-sm md:aspect-square"

            >
              <Image
                key={images[selectedImage]}

                src={images[selectedImage]}
                alt={[product.name, selectedSubProduct?.name]
                  .filter(Boolean)
                  .join(" · ")}
                fill
                unoptimized
                priority
                onError={fallback}
                className="shop-enter pb-detail-image object-contain"
              />
              {images.length > 1 && (
                <>
                  {[-1, 1].map((step) => (
                    <button
                      key={step}
                      type="button"
                      aria-label={step < 0 ? "Previous image" : "Next image"}
                      onClick={() =>
                        setSelectedImage(
                          (i) => (i + step + images.length) % images.length,
                        )
                      }
                      className={`absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-brand-forest shadow-sm ${step < 0 ? "left-2" : "right-2"}`}
                    >
                      {step < 0 ? (
                        <ChevronLeft size={20} />
                      ) : (
                        <ChevronRight size={20} />
                      )}
                    </button>
                  ))}
                  <span className="absolute bottom-3 right-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold tabular-nums">
                    {selectedImage + 1} / {images.length}
                  </span>
                </>
              )}
            </div>
            {images.length > 1 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {images.map((src, i) => (
                  <button
                    key={src + i}
                    type="button"
                    aria-label={`Show image ${i + 1}`}
                    aria-pressed={selectedImage === i}
                    onClick={() => setSelectedImage(i)}
                    className="relative aspect-square w-[min(17%,5rem)] overflow-hidden rounded-xl bg-white"
                  >
                    <Image
                      src={src}
                      fill
                      unoptimized
                      alt=""
                      onError={fallback}
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="min-w-0">
            <nav
              aria-label="Breadcrumb"
              className="mb-3 flex flex-wrap items-center gap-2 text-sm font-medium text-brand-forest"
            >
              <Link href="/home">Home</Link>
              <ChevronRight size={14} />
              <Link href="/categories">Categories</Link>
              {product.category?.name && (
                <>
                  <ChevronRight size={14} />
                  <Link href={"/categories?categoryId=" + product.categoryId}>
                    {product.category.name}
                  </Link>
                </>
              )}
            </nav>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h1 className="shop-title min-w-0 flex-1 [overflow-wrap:anywhere]">
                {formatProductDisplayName(product.name, selectedSubProduct?.name ?? "")}
              </h1>
              {selectedSubProduct && (
                <TooltipProvider delayDuration={200}>
                  <Tooltip label={wishlistLabel}>
                    <button
                      type="button"
                      aria-label={wishlistLabel}
                      aria-pressed={isWishlisted}
                      disabled={busy}
                      onClick={handleWishlist}
                      className="pb-wishlist-button grid size-12 shrink-0 place-items-center text-brand-forest"
                    >
                      <Heart
                        size={32}
                        strokeWidth={1.8}
                        className="fill-current"
                        fillOpacity={isWishlisted ? 1 : 0}
                      />
                    </button>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
            {subtitle && subtitle !== selectedSubProduct?.description?.trim() && (
              <p className="mt-2 text-base leading-6 text-brand-charcoal/80">
                {subtitle}
              </p>
            )}
            {rating > 0 && reviewCount > 0 && (
              <p className="mt-2 flex items-center gap-2 text-sm">
                <Star size={17} className="fill-brand-gold text-brand-gold" />
                <strong>{rating.toFixed(1)}</strong>
                {reviewCount} {reviewCount === 1 ? "review" : "reviews"}
              </p>
            )}
            <fieldset
              hidden
              disabled={busy}
              className="mt-5 min-w-0 border-t border-brand-border"
            >
              <legend className="pr-4 font-bold">Choose an option</legend>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:gap-3">
                {activeSubProducts.map((option) => {
                  const active = selectedSubProductId === option.id;
                  const photo = getTextList(option.imageUrls)[0];
                  return (
                    <button
                      type="button"
                      key={option.id}
                      aria-pressed={active}
                      className={
                        choice +
                        " flex items-center gap-2 text-sm font-semibold sm:text-base"
                      }
                      onClick={() => {
                        if (active) return;
                        setSelectedSubProductId(option.id);
                        setSelectedVariantId(firstPackage(option));
                        setSelectedImage(0);
                        setQuantity(1);

                      }}
                    >
                      {photo && (
                        <Image
                          src={photo}
                          width={42}
                          height={42}
                          alt=""
                          unoptimized
                          onError={fallback}
                          className="size-9 shrink-0 rounded-lg object-cover sm:size-11"
                        />
                      )}
                      <span className="min-w-0 flex-1">{option.name}</span>
                      {active && (
                        <CheckCircle2 aria-hidden="true" size={17} className="shrink-0 text-brand-forest" />
                      )}
                    </button>
                  );
                })}
              </div>
              {!activeSubProducts.length && <p>No active options available.</p>}
            </fieldset>
            {selectedSubProduct && (
              <div key={selectedSubProduct.id} className="shop-enter">
                <div className="mt-3 flex flex-wrap gap-2">
                  {Array.from(
                    new Set([
                      ...getTextList(selectedSubProduct.badges),
                      ...getTextList(selectedSubProduct.tags),
                    ]),
                  ).map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-brand-forest/15 bg-accent px-3.5 py-1.5 text-sm font-semibold text-brand-forest"
                    >
                      {tag.replaceAll("_", " ")}
                    </span>
                  ))}
                </div>
                <fieldset disabled={busy} hidden={!variants.length} className="mt-5 min-w-0">
                  <legend className="font-bold">Select package size</legend>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {variants.map((variant) => (
                      <button
                        type="button"
                        key={variant.id}
                        aria-pressed={selectedVariantId === variant.id}
                        className={choice}
                        disabled={variant.stock <= 0}
                        onClick={() => {
                          if (selectedVariantId === variant.id) return;
                          setSelectedVariantId(variant.id);
                          setQuantity(1);

                        }}
                      >
                        <span className="flex flex-wrap items-center justify-between gap-1 font-bold">
                          {formatPackageSize(variant)}
                          <span className="text-sm font-semibold text-brand-forest">
                            ₹{Number(variant.price)}
                          </span>
                        </span>
                        {!/^\d+(?:\.\d+)?\s*k?g$/i.test(variant.name.trim()) && (
                          <span className="block text-sm">{variant.name}</span>
                        )}
                      </button>
                    ))}
                  </div>
                </fieldset>
                {selectedVariant && (
                  <div
                    key={selectedVariant.id}
                    className="shop-enter mt-5 rounded-2xl border border-brand-border bg-white p-4 shadow-sm sm:p-5"
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <div className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                        <strong className="text-2xl lg:text-3xl tracking-tight text-brand-forest">
                          ₹{currentPrice}
                        </strong>
                        {currentMrp > currentPrice && (
                          <del className="text-sm text-brand-charcoal/75">
                            MRP ₹{currentMrp}
                          </del>
                        )}
                        {discount > 0 && (
                          <span className="rounded-full bg-accent px-2 py-1 text-xs font-bold text-brand-forest">
                            {discount}% off
                          </span>
                        )}
                      </div>

                      {selectedVariant.stock > 0 && (
                        <div className="flex shrink-0 items-center rounded-xl bg-brand-cream">
                          <button
                            aria-label="Decrease quantity"
                            disabled={busy || quantity <= 1}
                            className="grid size-11 place-items-center"
                            onClick={handleQuantityDecrease}
                          >
                            <Minus size={16} />
                          </button>
                          <span className="min-w-6 text-center font-bold">
                            {quantity}
                          </span>
                          <button
                            aria-label="Increase quantity"
                            disabled={busy || quantity >= selectedVariant.stock}
                            className="grid size-11 place-items-center"
                            onClick={handleQuantityIncrease}
                          >
                            <Plus size={16} />
                          </button>
                        </div>
                      )}

                    </div>
                    {selectedVariant.stock > 0 && (
                      <>
                        <div className="mt-4 grid gap-2 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
                          <Button
                            variant="gold"
                            className="h-12 font-bold"
                            disabled={busy || quantity > selectedVariant.stock}
                            onClick={handleAddToCart}
                          >
                            <ShoppingCart size={18} />
                            {addingCart ? "Adding..." : "Add to Cart"}
                          </Button>
                          <Button
                            variant="outline"
                            className="h-12 font-bold text-brand-forest"
                            disabled={busy || quantity > selectedVariant.stock}
                            onClick={handleBuyNow}
                          >
                            {buyingNow ? "Please wait..." : "Buy Now"}
                          </Button>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                          <span className="flex items-center gap-2">
                            <Banknote size={17} className="text-brand-forest" />
                            Cash on delivery
                          </span>
                          <strong>
                            Total ₹{Number(totalPrice.toFixed(2))}
                          </strong>
                        </div>
                      </>
                    )}
                  </div>
                )}
                <ProductInformation option={selectedSubProduct} />
              </div>
            )}
          </div>
        </section>
        {/* You May Also Like */}

        {relatedProducts.length > 0 && (
          <section aria-labelledby="recommendations-title" className="mt-8">
            <div className="flex items-end justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
                  You May Also Like
                </p>
                <h2 id="recommendations-title" className="mt-1 text-xl font-bold text-primary sm:text-3xl">
                  More from ProteinBay
                </h2>
              </div>
              <Link href="/categories" className="flex shrink-0 items-center gap-2 text-sm font-semibold text-primary">
                View all <ArrowRight size={16} />
              </Link>
            </div>

            <div className="mt-4 grid snap-x auto-cols-[80%] grid-flow-col gap-4 overflow-x-auto pb-1 sm:auto-cols-[42%] md:auto-cols-[34%] lg:grid-flow-row lg:grid-cols-4 lg:overflow-visible">
              {relatedProducts.map(item => {
                const discount = item.mrp > item.price
                  ? Math.round(((item.mrp - item.price) / item.mrp) * 100)
                  : 0;

                return (
                  <Link key={item.id} href={`/products/${item.id}`} className="product-tile snap-start">
                    <div className="relative aspect-[5/4] overflow-hidden bg-brand-cream">
                      <Image fill unoptimized src={item.image} alt="" onError={fallback} className="object-cover" />
                      {discount > 0 && (
                        <span className="absolute bottom-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-primary shadow-sm">
                          {discount}% OFF
                        </span>
                      )}
                    </div>
                    <div className="px-4 py-3">
                      <h3 className="line-clamp-1 text-sm font-bold text-primary">{item.name}</h3>
                      <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{item.description}</p>
                      <div className="mt-2">
                        <span className="text-sm font-bold text-primary">₹{item.price}</span>
                        {item.mrp > item.price && (
                          <del className="ml-2 text-xs text-muted-foreground">₹{item.mrp}</del>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  );
};

export default ProductView;
function ProductInformation({ option }: { option: CatalogSubProduct }) {
  const facts = option.nutritionFacts;
  const nutrition =
    facts && typeof facts === "object" && !Array.isArray(facts)
      ? Object.entries(facts).filter(
          ([, v]) =>
            typeof v === "number" || (typeof v === "string" && v.trim()),
        )
      : [];
  const sections = [
    {
      title: "Description",
      icon: FileText,
      items: getTextList(option.description),
    },
    {
      title: "Ingredients",
      icon: Leaf,
      items: getTextList(option.ingredients),
    },
    { title: "Benefits", icon: Heart, items: getTextList(option.benefits) },
    {
      title: "Nutrition facts",
      icon: ChartColumn,
      items: nutrition.map(([key, value]) => key + " · " + value),
    },
    {
      title: "How to use",
      icon: ListOrdered,
      items: getTextList(option.howToUse),
    },
    {
      title: "Storage information",
      icon: Package,
      items: getTextList(option.storageInformation),
    },
  ].filter((section) => section.items.length);
  if (!sections.length) return null;
  return (
    <div className="mt-6 divide-y divide-brand-border border-y border-brand-border">
      {sections.map(({ title, icon: Icon, items }) => (
        <details key={title} className="group product-info" open>
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-md py-3 font-semibold [&::-webkit-details-marker]:hidden">
            <Icon size={18} className="text-brand-forest" />
            {title}
            <ChevronDown
              size={17}
              className="ml-auto motion-safe:transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="shop-enter space-y-1 pb-4 pl-8 text-sm leading-6">
            {items.map((item, index) => (
              <p key={index} className="whitespace-pre-line">
                {title === "How to use" && index + 1 + ". "}
                {item}
              </p>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

function ProductPageSkeleton() {
  return (
    <main className="shop-page">
      <div className="shop-wrap grid product-width gap-6 md:grid-cols-2">
        <Skeleton className="aspect-[5/4] max-h-[32rem] rounded-3xl" />
        <div className="space-y-5">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      </div>
    </main>
  );
}
