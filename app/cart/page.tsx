"use client";
import { Checkbox } from "@/components/ui/checkbox";
import { ShopLoading, ShopError } from "../ShopState";
import { toast } from "react-toastify";
import Image from "next/image";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { FaLock, FaRegTrashAlt, FaShieldAlt, FaTag } from "react-icons/fa";
import { FiArrowRight, FiGift, FiHome, FiInfo } from "react-icons/fi";
import { IoChevronDown, IoChevronUp } from "react-icons/io5";
import { PiShoppingCartBold } from "react-icons/pi";
import { MdOutlineLocalShipping } from "react-icons/md";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import axios from "axios";
import { getCartItems } from "@/lib/cartApi";
import { formatGrams } from "@/lib/catalog";
import {
  hasAuthSession,
  redirectToLogin,
  requireAuthentication,
} from "@/lib/authSession";

type CartItem = {
  id: string;
  productId: string;
  name: string;
  subtitle: string;
  price: number;
  mrp?: number;
  variantId: string;
  variants: Array<{
    id: string;
    name: string;
    packageSize: number;
    packageUnit: string;
    stock: number;
    price: number;
    mrp: number;
    isActive: boolean;
  }>;
  quantity: number;
  image: string;
  badge?: string;
};

type Coupon = {
  id?: string;
  code: string;
  discount?: number;
  discountAmount?: number;
  discountValue?: number;
  amount?: number;
  percentage?: number;
  discountType?: string;
  type?: string;
  value?: number;
  minOrderAmount?: number;
  minimumOrderAmount?: number;
  maxDiscount?: number;
  maximumDiscountAmount?: number;
  isActive?: boolean;
  startsAt?: string;
  expiresAt?: string;
};

const API_URL = process.env.NEXT_PUBLIC_API_URL;

const Cart = () => {
  const router = useRouter();
  const [cartItems, setCartItems] = useState<CartItem[]>([]);

  const [coupon, setCoupon] = useState("");

  const [coupons, setCoupons] = useState<Coupon[]>([]);

  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);

  const [couponDiscount, setCouponDiscount] = useState(0);

  const [useReferralBonus, setUseReferralBonus] = useState(false);

  const [referralBalance, setReferralBalance] = useState(0);

  const [couponError, setCouponError] = useState("");

  const [showCouponList, setShowCouponList] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [currentTime] = useState(() => new Date().getTime());

  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(true);

  const [deliveryFee, setDeliveryFee] = useState<number | null>(null);

  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);

  const fetchCartItems = useCallback(async () => {
    const action = { kind: "navigate" as const, returnTo: "/cart" as const };
    const authorized = await requireAuthentication(router, action, () => {
      setLoadError(true);
      setLoading(false);
    });
    if (!authorized) return;

    try {
      const cartData = await getCartItems();

      setLoadError(false);
      setCartItems(cartData.items ?? []);
      setDeliveryFee(cartData.deliveryFee ?? null);
      setReferralBalance(cartData.referralBalance ?? 0);

      // notify other parts of the app (Navbar) that cart updated
      window.dispatchEvent(new Event("cartUpdated"));
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        redirectToLogin(router, action);
        return;
      }

      setLoadError(true);

      setCartItems([]);
      setDeliveryFee(null);
      setReferralBalance(0);
      setUseReferralBonus(false);

      window.dispatchEvent(new Event("cartUpdated"));
    } finally {
      setLoading(false);
    }
  }, [router]);
  useEffect(() => {
    async function load() {
      await fetchCartItems();
    }
    void load();
  }, [fetchCartItems]);

  useEffect(() => {
    const fetchCoupons = async () => {
      if (!hasAuthSession()) {
        return;
      }

      try {
        const response = await axios.get(`${API_URL}/coupons`, {
          withCredentials: true,
        });

        const result = response.data;

        if (!result?.success) {
          throw new Error(result?.message || "Failed to fetch coupons");
        }

        const couponData = Array.isArray(result?.data)
          ? result.data
          : (result?.data?.coupons ?? []);

        setCoupons(couponData);
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          redirectToLogin(router, {
            kind: "navigate",
            returnTo: "/cart",
          });
          return;
        }

        toast.error("Unable to load coupons.");
        setCoupons([]);
      }
    };

    fetchCoupons();
  }, [router]);

  const subtotal = useMemo(() => {
    return cartItems.reduce(
      (total, item) => total + item.price * item.quantity,
      0,
    );
  }, [cartItems]);

  const totalItems = useMemo(() => {
    return cartItems.reduce((total, item) => total + item.quantity, 0);
  }, [cartItems]);

  const referralDiscount = useReferralBonus
    ? Math.min(referralBalance, subtotal + (deliveryFee ?? 0))
    : 0;

  const totalDiscount = couponDiscount + referralDiscount;

  const totalBeforeDiscount = subtotal + (deliveryFee ?? 0);

  const payableAmount = Math.max(0, totalBeforeDiscount - totalDiscount);

  const updateQuantity = async (itemId: string, newQuantity: number) => {
    if (newQuantity < 1) {
      return;
    }

    if (updatingItemId === itemId) {
      return;
    }

    try {
      setUpdatingItemId(itemId);

      await axios.patch(
        `${API_URL}/cart/items/${itemId}`,
        {
          quantity: newQuantity,
        },
        {
          withCredentials: true,
        },
      );

      await fetchCartItems();
    } catch {
      toast.error("Unable to update this quantity.");
    } finally {
      setUpdatingItemId(null);
    }
  };

  const removeItem = async (itemId: string) => {
    if (updatingItemId === itemId) {
      return;
    }

    try {
      setUpdatingItemId(itemId);

      await axios.delete(`${API_URL}/cart/items/${itemId}`, {
        withCredentials: true,
      });

      await fetchCartItems();
    } catch {
      toast.error("Unable to remove this item.");
    } finally {
      setUpdatingItemId(null);
    }
  };

  const changeVariant = async (itemId: string, productVariantId: string) => {
    if (!productVariantId || updatingItemId === itemId) return;
    try {
      setUpdatingItemId(itemId);
      await axios.patch(
        `${API_URL}/cart/items/${itemId}/variant`,
        { productVariantId },
        { withCredentials: true },
      );
      await fetchCartItems();
    } catch (error) {
      const message = axios.isAxiosError(error)
        ? error.response?.data?.message
        : undefined;
      toast.error(message || "Unable to change this package.");
    } finally {
      setUpdatingItemId(null);
    }
  };

  const getCouponDiscount = (selectedCoupon: Coupon) => {
    const fixedDiscount =
      selectedCoupon.discountAmount ??
      selectedCoupon.discount ??
      selectedCoupon.amount;

    const percentage =
      selectedCoupon.percentage ??
      (selectedCoupon.discountType?.toUpperCase() === "PERCENTAGE" ||
      selectedCoupon.type?.toUpperCase() === "PERCENTAGE"
        ? (selectedCoupon.discountValue ?? selectedCoupon.value)
        : undefined);

    const type = (
      selectedCoupon.discountType ??
      selectedCoupon.type ??
      ""
    ).toUpperCase();

    if (type === "PERCENTAGE" || type === "PERCENT") {
      const percentageValue = Number(percentage ?? 0);

      let calculatedDiscount = (subtotal * percentageValue) / 100;

      if (
        (selectedCoupon.maxDiscount !== undefined &&
          selectedCoupon.maxDiscount !== null) ||
        (selectedCoupon.maximumDiscountAmount !== undefined &&
          selectedCoupon.maximumDiscountAmount !== null)
      ) {
        calculatedDiscount = Math.min(
          calculatedDiscount,
          Number(
            selectedCoupon.maxDiscount ?? selectedCoupon.maximumDiscountAmount,
          ),
        );
      }

      return Math.min(calculatedDiscount, subtotal);
    }

    if (fixedDiscount !== undefined && fixedDiscount !== null) {
      return Math.min(Number(fixedDiscount), subtotal);
    }

    const genericValue =
      selectedCoupon.discountValue ?? selectedCoupon.value ?? 0;

    return Math.min(Number(genericValue), subtotal);
  };

  const applyCoupon = (couponCode = coupon) => {
    const code = couponCode.trim().toUpperCase();
    const currentTime = new Date().getTime();

    setCouponError("");

    if (!code) {
      setCouponError("Please enter a coupon code.");
      return;
    }

    const selectedCoupon = coupons.find(
      (item) => item.code?.toUpperCase() === code,
    );

    if (!selectedCoupon) {
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError("Invalid or expired coupon.");
      return;
    }

    if (selectedCoupon.isActive === false) {
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError("This coupon is no longer active.");
      return;
    }

    if (
      selectedCoupon.startsAt &&
      new Date(selectedCoupon.startsAt).getTime() > currentTime
    ) {
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError("This coupon is not available yet.");
      return;
    }

    if (
      selectedCoupon.expiresAt &&
      new Date(selectedCoupon.expiresAt).getTime() < currentTime
    ) {
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError("This coupon has expired.");
      return;
    }

    const minimumOrderAmount =
      selectedCoupon.minOrderAmount ?? selectedCoupon.minimumOrderAmount;

    if (
      minimumOrderAmount !== undefined &&
      subtotal < Number(minimumOrderAmount)
    ) {
      setAppliedCoupon(null);
      setCouponDiscount(0);

      setCouponError(`Minimum order value is ₹${Number(minimumOrderAmount)}.`);

      return;
    }

    const discount = getCouponDiscount(selectedCoupon);

    if (discount <= 0) {
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError("This coupon does not have a valid discount.");
      return;
    }

    setAppliedCoupon(selectedCoupon.code);

    setCouponDiscount(Math.round(discount));
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponDiscount(0);
    setCoupon("");
    setCouponError("");
  };

  const getCouponUnavailableReason = (availableCoupon: Coupon) => {
    const minimum = availableCoupon.minOrderAmount ?? availableCoupon.minimumOrderAmount;
    if (availableCoupon.isActive === false) return "Unavailable";
    if (availableCoupon.startsAt && new Date(availableCoupon.startsAt).getTime() > currentTime) return "Not active yet";
    if (availableCoupon.expiresAt && new Date(availableCoupon.expiresAt).getTime() < currentTime) return "Expired";
    if (minimum !== undefined && subtotal < Number(minimum)) return `Requires ₹${Number(minimum)} minimum order`;
    return null;
  };

  const getCouponDescription = (availableCoupon: Coupon) => {
    const minimum = availableCoupon.minOrderAmount ?? availableCoupon.minimumOrderAmount;
    const maximum = availableCoupon.maxDiscount ?? availableCoupon.maximumDiscountAmount;
    const type = (availableCoupon.discountType ?? availableCoupon.type ?? "").toUpperCase();
    const value = availableCoupon.percentage ?? availableCoupon.discountValue ?? availableCoupon.discount ?? availableCoupon.value ?? 0;
    if (type === "PERCENTAGE" || type === "PERCENT") {
      return `Get ${value}% OFF${minimum ? ` on orders above ₹${minimum}` : " on eligible orders"}${maximum ? `. Save up to ₹${maximum}!` : "!"}`;
    }
    return `Enjoy ₹${value} OFF${minimum ? ` when your order reaches ₹${minimum}` : " on your order"}.`;
  };

  const formatVariantLabel = (variant: CartItem["variants"][number]) =>
    formatGrams(variant.packageSize * (variant.packageUnit.toLowerCase() === "kg" ? 1000 : 1));

  const eligibleCoupons = coupons.filter(
    (availableCoupon) => !getCouponUnavailableReason(availableCoupon),
  );

  if (loading) return <ShopLoading label="Loading your cart" />;
  if (loadError) return <ShopError message="We couldn't load your cart." />;

  if (cartItems.length === 0) {
    return (
      <main className="shop-page">
        <div className="mx-auto flex min-h-[70vh] max-w-7xl items-center justify-center px-4 py-12">
          <div className="max-w-md text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-accent text-brand-forest">
              <PiShoppingCartBold size={34} />
            </div>

            <h1 className="mt-6 text-2xl font-bold text-brand-charcoal">
              Your cart is empty
            </h1>

            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Looks like you haven&apos;t added anything to your cart yet.
            </p>

            <Link
              href="/categories"
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-gold px-6 font-semibold text-brand-charcoal"
            >
              Explore Products
              <span>→</span>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="shop-page">
      <div className="shop-wrap">
        {/* PAGE HEADER */}

        <nav className="mb-7 flex items-center gap-2 text-sm text-brand-muted" aria-label="Breadcrumb">
          <Link href="/home" className="inline-flex items-center gap-2 font-medium transition-colors hover:text-brand-forest">
            <FiHome size={15} className="text-brand-forest" />
            Home
          </Link>
          <span aria-hidden="true">›</span>
          <span className="font-semibold text-brand-charcoal">My Cart</span>
        </nav>

        <div className="border-b border-brand-border/70 pb-6">
          <div className="flex items-center gap-4">
            <div className="hidden h-[4.25rem] w-[4.25rem] shrink-0 items-center justify-center rounded-2xl bg-accent text-brand-forest sm:flex">
              <PiShoppingCartBold size={28} />
            </div>
            <div>
          <p className="shop-kicker">Your basket</p>
          <h1 className="mt-2 shop-title">
            Your Cart{" "}
            <span className="text-brand-forest">
              ({totalItems} {totalItems === 1 ? "Item" : "Items"})
            </span>
          </h1>

          <p className="mt-2 max-w-xl text-sm text-brand-muted">
            Review your items and proceed to checkout.
          </p>
            </div>
          </div>
        </div>

        {/* MAIN GRID */}

        <div className="mt-7 grid items-start gap-6 xl:grid-cols-[minmax(0,1.95fr)_minmax(330px,0.85fr)]">
          {/* LEFT - CART ITEMS */}

          <section className="rounded-[1.75rem] border border-brand-border bg-white p-4 shadow-[0_14px_40px_rgba(35,53,43,0.07)] sm:p-6 lg:p-7">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-brand-charcoal">
                Items in your cart
              </h2>

              <span className="text-xs font-medium text-muted-foreground">
                {totalItems} {totalItems === 1 ? "item" : "items"}
              </span>
            </div>

            <div className="mt-5 overflow-hidden rounded-2xl border border-brand-border">
              <div className="hidden grid-cols-[minmax(300px,1fr)_172px_95px_132px_78px_48px] gap-3 border-b border-brand-border bg-brand-cream/60 px-5 py-4 text-sm font-bold text-brand-forest xl:grid">
                <span>Product</span><span>Variant</span><span>Price</span><span>Quantity</span><span>Total</span><span aria-hidden="true" />
              </div>
              <div className="divide-y divide-brand-border">
                {cartItems.map((item) => {
                  const isUpdating = updatingItemId === item.id;
                  return (
                    <Fragment key={item.id}>
                      <div className="rounded-xl bg-white p-3 transition-colors hover:bg-brand-cream/30 sm:hidden">
                        <Link href={`/products/${item.productId}`} className="flex min-w-0 items-center gap-3">
                          <span className="relative size-[4.5rem] shrink-0 overflow-hidden rounded-xl bg-brand-cream">
                            <Image src={item.image} alt={item.name} fill className="object-cover object-center" />
                          </span>
                          <span className="min-w-0">
                            <span className="block whitespace-normal break-normal text-sm font-bold leading-5 text-brand-charcoal">{item.name}</span>
                            <Select value={item.variantId} onValueChange={(value) => changeVariant(item.id, value)} disabled={isUpdating}>
                              <SelectTrigger aria-label={`Select package for ${item.name}`} className="mt-1 h-10 w-[115px] max-w-full rounded-lg border-brand-border bg-brand-cream px-2 text-xs font-semibold text-brand-forest">
                                <SelectValue placeholder={item.subtitle || "Package"} />
                              </SelectTrigger>
                              <SelectContent position="popper" className="border-brand-border bg-white p-1 shadow-xl">
                                {item.variants.length > 0 ? item.variants.map((variant) => <SelectItem key={variant.id} value={variant.id} disabled={variant.stock < item.quantity} className="px-3 py-3 text-sm data-[highlighted]:bg-accent data-[highlighted]:text-brand-forest data-[state=checked]:bg-accent data-[state=checked]:font-semibold data-[state=checked]:text-brand-forest">{formatVariantLabel(variant)}{variant.stock < item.quantity ? " (Unavailable)" : ""}</SelectItem>) : <SelectItem value={item.variantId} className="px-3 py-3">{item.subtitle || "Package"}</SelectItem>}
                              </SelectContent>
                            </Select>
                            <span className="mt-1 flex items-center gap-2 text-sm font-bold text-brand-charcoal">
                              ₹{item.price}
                              {item.mrp !== undefined && item.mrp > item.price && <span className="text-xs font-normal text-brand-muted line-through">₹{item.mrp}</span>}
                            </span>
                          </span>
                        </Link>
                        <div className="mt-3 flex min-w-0 items-center justify-between gap-2 border-t border-brand-border pt-3">
                          <div className="flex h-10 shrink-0 items-center overflow-hidden rounded-lg border border-brand-border">
                            <Button onClick={() => updateQuantity(item.id, item.quantity - 1)} disabled={item.quantity <= 1 || isUpdating} variant="ghost" aria-label="Decrease quantity" className="size-10 p-0 text-brand-forest">−</Button>
                            <span className="flex h-8 min-w-8 items-center justify-center border-x border-brand-border px-2 text-[15px] font-bold text-brand-charcoal">{isUpdating ? "..." : item.quantity}</span>
                            <Button onClick={() => updateQuantity(item.id, item.quantity + 1)} disabled={isUpdating} variant="ghost" aria-label="Increase quantity" className="size-10 p-0 text-brand-forest">+</Button>
                          </div>
                          <p className="min-w-0 text-sm font-bold text-brand-charcoal">₹{item.price * item.quantity}</p>
                          <Button onClick={() => removeItem(item.id)} disabled={isUpdating} variant="ghost" aria-label={isUpdating ? "Removing item" : `Remove ${item.name}`} title="Remove item" className="h-9 w-9 shrink-0 p-0 text-red-600 hover:bg-red-50 hover:text-red-700"><FaRegTrashAlt size={14} /></Button>
                        </div>
                      </div>
                      <div className="hidden min-w-0 grid-cols-1 gap-4 bg-white p-5 transition-colors hover:bg-brand-cream/30 sm:grid sm:grid-cols-2 xl:grid-cols-[minmax(300px,1fr)_172px_95px_132px_78px_48px] xl:items-center xl:px-5">
                      <Link href={`/products/${item.productId}`} className="col-span-1 flex min-w-0 items-center gap-3 sm:col-span-2 xl:col-span-1">
                        <span className="relative size-[4.75rem] shrink-0 overflow-hidden rounded-xl bg-brand-cream xl:size-[5.5rem]">
                          <Image src={item.image} alt={item.name} fill className="object-cover object-center" />
                        </span>
                        <span className="min-w-0 break-normal [overflow-wrap:normal]">
                          <span className="block whitespace-normal text-base font-bold text-brand-charcoal sm:text-lg">{item.name}</span>
                          {item.badge && <span className="mt-1 inline-flex rounded-full bg-brand-cream px-2 py-0.5 text-[10px] font-semibold text-brand-forest">{item.badge}</span>}
                        </span>
                      </Link>
                      <Select value={item.variantId} onValueChange={(value) => changeVariant(item.id, value)} disabled={isUpdating}>
                      <SelectTrigger aria-label={`Select package for ${item.name}`} className="!h-11 w-[115px] min-w-[115px] shrink-0 rounded-lg border-brand-border bg-white px-4 py-0 text-sm font-semibold text-brand-charcoal">
                          <SelectValue placeholder={item.subtitle || "Package"} />
                        </SelectTrigger>
                        <SelectContent position="popper" className="border-brand-border bg-white p-1 shadow-xl">
                          {item.variants.length > 0 ? item.variants.map((variant) => <SelectItem key={variant.id} value={variant.id} disabled={variant.stock < item.quantity} className="px-3 py-3 text-sm data-[highlighted]:bg-accent data-[highlighted]:text-brand-forest data-[state=checked]:bg-accent data-[state=checked]:font-semibold data-[state=checked]:text-brand-forest">{formatVariantLabel(variant)}{variant.stock < item.quantity ? " (Unavailable)" : ""}</SelectItem>) : <SelectItem value={item.variantId} className="px-3 py-3">{item.subtitle || "Package"}</SelectItem>}
                        </SelectContent>
                      </Select>
                      <span className="flex items-center gap-2 text-sm font-bold text-brand-charcoal">₹{item.price}{item.mrp !== undefined && item.mrp > item.price && <span className="text-xs font-normal text-brand-muted line-through">₹{item.mrp}</span>}</span>
                      <div className="flex items-center justify-between gap-3 xl:justify-start">
                        <div className="flex h-[42px] items-center overflow-hidden rounded-lg border border-brand-border">
                          <Button onClick={() => updateQuantity(item.id, item.quantity - 1)} disabled={item.quantity <= 1 || isUpdating} variant="ghost" aria-label="Decrease quantity" className="size-[42px] p-0 text-brand-forest">−</Button>
                          <span className="flex h-8 min-w-8 items-center justify-center border-x border-brand-border px-2 text-[15px] font-bold text-brand-charcoal">{isUpdating ? "..." : item.quantity}</span>
                          <Button onClick={() => updateQuantity(item.id, item.quantity + 1)} disabled={isUpdating} variant="ghost" aria-label="Increase quantity" className="size-[42px] p-0 text-brand-forest">+</Button>
                        </div>
                      </div>
                      <div className="flex items-center"><p className="text-base font-bold text-brand-charcoal">₹{item.price * item.quantity}</p></div>
                      <div className="flex items-center justify-end">
                        <Button onClick={() => removeItem(item.id)} disabled={isUpdating} variant="ghost" aria-label={isUpdating ? "Removing item" : `Remove ${item.name}`} title="Remove item" className="h-9 w-9 p-0 text-red-600 hover:bg-red-50 hover:text-red-700"><FaRegTrashAlt size={14} /></Button>
                      </div>
                    </div>
                    </Fragment>
                  );
                })}
              </div>
            </div>

            {/* Secure checkout */}

            <div className="mt-5 flex items-center gap-4 rounded-2xl border border-brand-border bg-accent/60 px-5 py-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/70 text-brand-forest">
                <FaShieldAlt size={23} />
              </div>

              <div>
                <p className="text-sm font-bold text-brand-forest">
                  100% Secure Checkout
                </p>

                <p className="mt-1 text-xs text-brand-muted sm:text-sm">
                  Your payments and personal details are safe with us.
                </p>
              </div>
            </div>
          </section>

          {/* RIGHT - ORDER SUMMARY */}

          <aside className="xl:sticky xl:top-24">
            <section className="rounded-[1.75rem] border border-brand-border bg-white p-5 shadow-[0_14px_40px_rgba(35,53,43,0.07)] sm:p-6 lg:p-7">
              {/* Header */}

              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-brand-charcoal">
                  Order Summary
                </h2>

                {/* Mobile toggle */}

                <Button
                  onClick={() => setMobileSummaryOpen(!mobileSummaryOpen)}
                  variant="ghost"
                  aria-expanded={mobileSummaryOpen}
                  aria-label="Toggle order summary"
                  className="xl:hidden"
                >
                  {mobileSummaryOpen ? (
                    <IoChevronUp size={16} />
                  ) : (
                    <IoChevronDown size={16} />
                  )}
                </Button>
              </div>

              {/* Desktop always visible / mobile expandable */}

              <div
                className={`${
                  mobileSummaryOpen ? "block" : "hidden"
                } mt-5 xl:block`}
              >
                {/* Price Breakdown */}

                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-brand-muted">
                      Subtotal ({totalItems}{" "}
                      {totalItems === 1 ? "Item" : "Items"})
                    </span>

                    <span className="font-medium text-brand-charcoal">
                      ₹{subtotal}
                    </span>
                  </div>

                  {/* DELIVERY FEE */}

                  {deliveryFee !== null && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-1.5 text-brand-muted">
                        <MdOutlineLocalShipping size={15} />
                        Delivery Fee
                        <FiInfo size={12} />
                      </span>

                      <span className="font-medium text-brand-charcoal">
                        ₹{deliveryFee}
                      </span>
                    </div>
                  )}

                  {couponDiscount > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-brand-muted">Savings</span>

                      <span className="font-semibold text-brand-forest">
                        -₹
                        {couponDiscount}
                      </span>
                    </div>
                  )}

                  {referralDiscount > 0 && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-brand-muted">Referral Bonus</span>

                      <span className="font-semibold text-brand-forest">
                        -₹
                        {referralDiscount}
                      </span>
                    </div>
                  )}
                </div>

                <div className="my-5 border-t border-brand-border" />

                {/* Total */}

                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-brand-charcoal">
                    Total
                  </span>

                  <span className="text-lg font-bold text-brand-charcoal">
                    ₹{Math.max(0, totalBeforeDiscount - totalDiscount)}
                  </span>
                </div>

                {/* COUPON */}

                <div className="mt-5 overflow-hidden rounded-2xl border border-brand-border bg-brand-cream/70 p-3.5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-accent text-brand-forest shadow-sm ring-1 ring-[#dfe8db]">
                        <FaTag size={13} />
                      </div>

                      <div>
                        <p className="text-base font-bold text-brand-forest">
                          Exclusive Offers
                        </p>
                        <p className="mt-0.5 text-sm text-brand-charcoal">
                          Discover savings available on your order.
                        </p>
                      </div>
                    </div>

                    {eligibleCoupons.length > 0 && (
                      <span className="rounded-full border border-brand-border bg-white px-3 py-1 text-xs font-bold text-brand-forest">
                        {eligibleCoupons.length} {eligibleCoupons.length === 1 ? "offer" : "offers"}
                      </span>
                    )}
                  </div>

                  {appliedCoupon ? (
                    <div className="mt-4 flex items-center justify-between rounded-2xl border border-brand-border bg-brand-cream px-3.5 py-2.5 shadow-sm">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-muted">
                          Applied
                        </p>
                        <p className="mt-1 text-sm font-bold text-brand-forest">
                          {appliedCoupon}
                        </p>
                        <p className="text-[11px] text-brand-muted">
                          ₹{couponDiscount} discount applied
                        </p>
                      </div>

                      <Button
                        onClick={removeCoupon}
                        variant="ghost"
                        className="h-9 rounded-xl px-3 text-xs font-semibold text-brand-charcoal"
                      >
                        Remove
                      </Button>
                    </div>
                  ) : (
                    <>
                      {eligibleCoupons.length > 0 && (
                        <div className="mt-4">
                          {eligibleCoupons.length > 1 ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setShowCouponList((value) => !value)
                                }
                                className="flex w-full items-center justify-between rounded-2xl border border-brand-border bg-brand-cream px-4 py-4 text-left shadow-sm transition-all"
                              >
                                <div className="flex items-center gap-3">
                                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-brand-forest ring-1 ring-[#dfe8db]">
                                    <FaTag size={15} />
                                  </div>

                                  <div>
                                    <p className="text-sm font-semibold text-brand-charcoal">
                                      View coupons & apply
                                    </p>
                                    <p className="text-[13px] text-brand-muted">
                                      {eligibleCoupons.length} offers available
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  <span className="rounded-full bg-accent px-2.5 py-1 text-[13px] font-bold text-brand-forest">
                                    {eligibleCoupons.length}
                                  </span>
                                  <span className="text-brand-forest">
                                    {showCouponList ? (
                                      <IoChevronUp size={16} />
                                    ) : (
                                      <IoChevronDown size={16} />
                                    )}
                                  </span>
                                </div>
                              </button>

                              {showCouponList && (
                                <div className="mt-3 space-y-3 rounded-2xl border border-brand-border bg-white/80 p-3 shadow-inner shadow-[#edf4e9]">
                                  {eligibleCoupons.map((availableCoupon) => {
                                    const minimumOrderAmount = availableCoupon.minOrderAmount ?? availableCoupon.minimumOrderAmount;
                                    const maxDiscountAmount = availableCoupon.maxDiscount ?? availableCoupon.maximumDiscountAmount;

                                    return (
                                      <button
                                        key={
                                          availableCoupon.id ||
                                          availableCoupon.code
                                        }
                                        type="button"
                                        onClick={() => {
                                          setCoupon(availableCoupon.code);
                                          applyCoupon(availableCoupon.code);
                                        }}
                                        className="group grid w-full grid-cols-[minmax(0,1fr)_72px] items-start gap-x-3 rounded-2xl border border-brand-border bg-brand-cream px-4 py-3.5 text-left shadow-sm transition-all hover:border-brand-forest/30 disabled:cursor-not-allowed disabled:opacity-60"
                                      >
                                        <div className="min-w-0">
                                          <span className="hidden">
                                            SAVE
                                          </span>

                                          <div className="grid flex-1 grid-cols-2 items-center gap-x-3">
                                            <span className="text-sm font-bold text-brand-forest">
                                              {availableCoupon.code}
                                            </span>
                                            <span className="text-right text-base font-bold text-brand-gold">
                                              {availableCoupon.discountType?.toUpperCase() ===
                                              "PERCENTAGE"
                                                ? `${availableCoupon.discountValue}% off`
                                                : `₹${availableCoupon.discountValue ?? availableCoupon.discount ?? 0} off`}
                                            </span>
                                            <span className="hidden">
                                              {minimumOrderAmount
                                                ? `Min order: ₹${minimumOrderAmount}`
                                                : "No min order"}
                                              {maxDiscountAmount
                                                ? ` • Max save: ₹${maxDiscountAmount}`
                                                : ""}
                                            </span>
                                            <span className="col-span-2 mt-1 text-[13px] text-brand-charcoal">
                                              {getCouponDescription(availableCoupon)}
                                            </span>
                                          </div>
                                        </div>

                                      <span className="row-start-1 col-start-2 self-center inline-flex h-10 min-w-[72px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-brand-forest px-3 text-xs font-bold text-white transition-colors">
                                          Apply
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="space-y-2">
                              {eligibleCoupons.map((availableCoupon) => {
                                const minimumOrderAmount = availableCoupon.minOrderAmount ?? availableCoupon.minimumOrderAmount;
                                const maxDiscountAmount = availableCoupon.maxDiscount ?? availableCoupon.maximumDiscountAmount;

                                return (
                                  <button
                                    key={
                                      availableCoupon.id || availableCoupon.code
                                    }
                                    type="button"
                                    onClick={() => {
                                      setCoupon(availableCoupon.code);
                                      applyCoupon(availableCoupon.code);
                                    }}
                                    className="group grid w-full grid-cols-[minmax(0,1fr)_72px] items-start gap-x-3 rounded-2xl border border-brand-border bg-brand-cream px-4 py-3.5 text-left shadow-sm transition-all hover:border-brand-forest/30 disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    <div className="min-w-0">
                                      <span className="hidden">
                                        SAVE
                                      </span>

                                      <div className="grid flex-1 grid-cols-2 items-center gap-x-3">
                                        <span className="text-sm font-bold text-brand-forest">
                                          {availableCoupon.code}
                                        </span>
                                        <span className="text-right text-base font-bold text-brand-gold">
                                          {availableCoupon.discountType?.toUpperCase() ===
                                          "PERCENTAGE"
                                            ? `${availableCoupon.discountValue}% off`
                                            : `₹${availableCoupon.discountValue ?? availableCoupon.discount ?? 0} off`}
                                        </span>
                                        <span className="hidden">
                                          {minimumOrderAmount
                                            ? `Min order: ₹${minimumOrderAmount}`
                                            : "No min order"}
                                          {maxDiscountAmount
                                            ? ` • Max save: ₹${maxDiscountAmount}`
                                            : ""}
                                        </span>
                                        <span className="col-span-2 mt-1 text-[13px] text-brand-charcoal">
                                          {getCouponDescription(availableCoupon)}
                                        </span>
                                      </div>
                                    </div>

                                    <span className="row-start-1 col-start-2 self-center inline-flex h-10 min-w-[72px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-brand-forest px-3 text-xs font-bold text-white transition-colors">
                                      Apply
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      {eligibleCoupons.length === 0 && (
                        <div className="mt-4 rounded-xl border border-dashed border-brand-border bg-white/70 px-4 py-4 text-center">
                          <p className="text-sm font-semibold text-brand-charcoal">No eligible offers right now</p>
                          <p className="mt-1 text-xs text-brand-muted">Try another coupon code below or check back later.</p>
                        </div>
                      )}

                      <div className="mt-4">
                        <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-muted">
                          Enter code manually
                        </label>

                        <div className="flex gap-2">
                          <input
                            value={coupon}
                            onChange={(e) => setCoupon(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                applyCoupon();
                              }
                            }}
                            placeholder="Have a Coupon Code?"
                            className="h-12 min-w-0 flex-1 rounded-2xl border border-brand-border bg-white/90 px-4 text-sm font-medium text-brand-charcoal shadow-inner shadow-[#eef5ef] outline-none transition-[border-color,box-shadow] placeholder:text-brand-muted focus:border-brand-forest focus:ring-2 focus:ring-brand-forest/20"
                          />

                          <Button
                            onClick={() => applyCoupon()}
                            variant="forest"
                            className="h-12 rounded-2xl px-5 text-sm font-bold shadow-sm"
                          >
                            Apply
                          </Button>
                        </div>
                      </div>
                    </>
                  )}

                  {couponError && (
                    <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-2.5 py-2 text-[11px] font-medium text-red-600">
                      {couponError}
                    </p>
                  )}
                </div>

                {/* REFERRAL BONUS */}

                {referralBalance > 0 && (
                  <div className="mt-4 rounded-xl border border-brand-border bg-brand-cream p-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-brand-forest">
                        <FiGift size={20} />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-bold text-brand-charcoal">
                            Use Referral Bonus
                          </p>

                          <FiInfo size={12} className="text-muted-foreground" />
                        </div>

                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Available balance: ₹{referralBalance}
                        </p>
                      </div>
                    </div>

                    <label className="mt-3 flex cursor-pointer items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          checked={useReferralBonus}
                          onCheckedChange={(checked) =>
                            setUseReferralBonus(checked === true)
                          }
                          className="h-4 w-4 cursor-pointer"
                        />

                        <span className="text-xs text-brand-charcoal">
                          Apply ₹{referralBalance} Available
                        </span>
                      </div>

                      {useReferralBonus && (
                        <span className="text-sm font-bold text-brand-forest">
                          -₹
                          {referralDiscount}
                        </span>
                      )}
                    </label>
                  </div>
                )}

                {/* PAYABLE */}

                <div className="mt-4 rounded-xl border border-brand-border bg-gradient-to-br from-brand-cream to-white p-4">
                  <p className="text-xs font-bold text-brand-charcoal">
                    Payable Amount
                  </p>

                  <p className="mt-2 text-3xl font-bold tracking-tight text-brand-forest">
                    ₹{payableAmount}
                  </p>

                  {totalDiscount > 0 && (
                    <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-brand-forest">
                      ✨ You will save ₹{totalDiscount} on this order!
                    </p>
                  )}
                </div>

                {/* CHECKOUT */}

                <Button
                  onClick={() =>
                    toast.info("Checkout is currently unavailable.", {
                      toastId: "checkout-unavailable",
                    })
                  }
                  variant="gold"
                  className="mt-5 h-12 w-full"
                >
                  <FaLock size={13} />
                  Proceed to Checkout
                  <FiArrowRight size={17} />
                </Button>

                <div className="mt-5 grid grid-cols-3 divide-x divide-brand-border border-t border-brand-border pt-4 text-center">
                  <div className="px-2 text-[10px] text-brand-muted"><FaShieldAlt size={16} className="mx-auto mb-1 text-brand-forest" /><span>Secure Payments</span></div>
                  <div className="px-2 text-[10px] text-brand-muted"><MdOutlineLocalShipping size={18} className="mx-auto mb-1 text-brand-forest" /><span>Fast Delivery</span></div>
                  <div className="px-2 text-[10px] text-brand-muted"><FiGift size={17} className="mx-auto mb-1 text-brand-forest" /><span>Easy Returns</span></div>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
};

export default Cart;
