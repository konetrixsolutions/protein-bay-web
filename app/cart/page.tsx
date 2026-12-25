"use client";
import { Checkbox } from "@/components/ui/checkbox";
import { ShopLoading, ShopError } from "../ShopState";
import { toast } from "react-toastify";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { FaLock, FaRegTrashAlt, FaShieldAlt, FaTag } from "react-icons/fa";
import { FiGift, FiInfo } from "react-icons/fi";
import { IoChevronDown, IoChevronUp } from "react-icons/io5";
import { PiShoppingCartBold } from "react-icons/pi";
import { MdOutlineLocalShipping } from "react-icons/md";
import { Button } from "@/components/ui/button";
import axios from "axios";
import { getCartItems } from "@/lib/cartApi";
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

  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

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

        <div>
          <h1 className="shop-title">
            My Cart{" "}
            <span className="text-brand-muted">
              ({totalItems} {totalItems === 1 ? "Item" : "Items"})
            </span>
          </h1>

          <p className="mt-2 text-sm text-muted-foreground">
            Review your items and proceed to checkout.
          </p>
        </div>

        {/* MAIN GRID */}

        <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(340px,1fr)]">
          {/* LEFT - CART ITEMS */}

          <section className="rounded-2xl border border-brand-border bg-white p-4 shadow-sm sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-brand-charcoal">
                Cart Items
              </h2>

              <span className="text-xs font-medium text-muted-foreground">
                {totalItems} {totalItems === 1 ? "item" : "items"}
              </span>
            </div>

            {/* Items */}

            <div className="mt-5 space-y-3">
              {cartItems.map((item) => {
                const isUpdating = updatingItemId === item.id;

                return (
                  <div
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
                        // navigate to product page
                        window.location.href = `/products/${item.productId}`;
                      } catch {}
                    }}
                    className="rounded-2xl border border-brand-border bg-white p-3 transition-all duration-200 sm:p-4"
                  >
                    <div className="grid grid-cols-[76px_minmax(0,1fr)] gap-3 sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-5">
                      {/* PRODUCT IMAGE */}

                      <Link
                        href={`/products/${item.productId}`}
                        className="relative aspect-square overflow-hidden rounded-xl bg-brand-cream"
                      >
                        <Image
                          src={item.image}
                          alt={item.name}
                          fill
                          className="object-contain p-2 transition-transform duration-300 sm:p-4"
                        />
                      </Link>

                      {/* PRODUCT INFORMATION */}

                      <div className="min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/products/${item.productId}`}
                            className="min-w-0"
                          >
                            <h3 className="text-sm font-bold text-brand-charcoal sm:text-base">
                              {item.name}
                            </h3>

                            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                              {item.subtitle}
                            </p>
                          </Link>
                        </div>

                        {/* Badge */}

                        {item.badge && (
                          <div className="mt-2 inline-flex rounded-lg border border-brand-border bg-brand-cream px-2.5 py-1 text-[11px] font-medium text-brand-forest">
                            {item.badge}
                          </div>
                        )}

                        {/* Bottom section */}

                        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                          {/* Price */}

                          <div>
                            <p className="text-base font-bold text-brand-charcoal">
                              ₹{item.price}
                            </p>

                            <Button
                              onClick={() => removeItem(item.id)}
                              disabled={isUpdating}
                              variant="outline"
                              className="mt-2"
                            >
                              <FaRegTrashAlt size={10} />
                              {isUpdating ? "Removing..." : "Remove"}
                            </Button>
                          </div>

                          {/* Quantity + Total */}

                          <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto sm:justify-end sm:gap-5">
                            {/* Quantity */}

                            <div className="flex h-11 shrink-0 items-center overflow-hidden rounded-lg border border-brand-border">
                              <Button
                                onClick={() =>
                                  updateQuantity(item.id, item.quantity - 1)
                                }
                                disabled={item.quantity <= 1 || isUpdating}
                                variant="ghost"
                                aria-label="Decrease quantity"
                                className="size-11 p-0 text-brand-forest"
                              >
                                −
                              </Button>

                              <span className="flex h-9 min-w-9 shrink-0 items-center justify-center border-x border-brand-border px-2 text-sm font-semibold text-brand-charcoal">
                                {isUpdating ? "..." : item.quantity}
                              </span>

                              <Button
                                onClick={() =>
                                  updateQuantity(item.id, item.quantity + 1)
                                }
                                disabled={isUpdating}
                                variant="ghost"
                                aria-label="Increase quantity"
                                className="size-11 p-0 text-brand-forest"
                              >
                                +
                              </Button>
                            </div>

                            {/* Item total */}

                            <p className="min-w-[70px] shrink-0 text-right text-sm font-bold text-brand-charcoal sm:text-base">
                              ₹{item.price * item.quantity}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Secure checkout */}

            <div className="mt-5 flex items-center gap-3 rounded-xl border border-brand-border bg-brand-cream px-4 py-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-brand-forest">
                <FaShieldAlt size={17} />
              </div>

              <div>
                <p className="text-xs font-bold text-brand-forest">
                  100% Secure Checkout
                </p>

                <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">
                  Your payments and personal details are safe with us.
                </p>
              </div>
            </div>
          </section>

          {/* RIGHT - ORDER SUMMARY */}

          <aside className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:overscroll-contain">
            <section className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm sm:p-6">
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
                  className="lg:hidden"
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
                } mt-5 lg:block`}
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
                      <span className="text-brand-muted">Coupon Discount</span>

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

                <div className="mt-5 overflow-hidden rounded-[26px] border border-brand-border bg-brand-cream p-3.5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      {/* <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-accent text-brand-forest shadow-sm ring-1 ring-[#dfe8db]">
                        <FaTag size={13} />
                      </div> */}

                      <div>
                        {/* <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-muted">
                          Offers
                        </p> */}
                        {/* <p className="text-xs font-bold text-brand-charcoal">
                          Have a Coupon Code?
                        </p> */}
                      </div>
                    </div>

                    {/* {coupons.length > 0 && (
                      <span className="rounded-full border border-brand-border bg-white/80 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-brand-forest">
                        {coupons.length}{" "}
                        {coupons.length === 1 ? "offer" : "offers"}
                      </span>
                    )} */}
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
                      {coupons.length > 0 && (
                        <div className="">
                          {coupons.length > 1 ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setShowCouponList((value) => !value)
                                }
                                className="flex w-full items-center justify-between rounded-2xl border border-brand-border bg-brand-cream px-3.5 py-3 text-left shadow-sm transition-all "
                              >
                                <div className="flex items-center gap-3">
                                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-brand-forest ring-1 ring-[#dfe8db]">
                                    <FaTag size={12} />
                                  </div>

                                  <div>
                                    <p className="text-[11px] font-bold text-brand-charcoal">
                                      View coupons & apply
                                    </p>
                                    <p className="text-[11px] text-brand-muted">
                                      {coupons.length} offers available
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  <span className="rounded-full bg-accent px-2 py-1 text-[11px] font-bold text-brand-forest">
                                    {coupons.length}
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
                                <div className="mt-3 space-y-2 rounded-2xl border border-brand-border bg-white/80 p-2.5 shadow-inner shadow-[#edf4e9]">
                                  {coupons.map((availableCoupon) => {
                                    const minimumOrderAmount =
                                      availableCoupon.minOrderAmount ??
                                      availableCoupon.minimumOrderAmount;
                                    const maxDiscountAmount =
                                      availableCoupon.maxDiscount ??
                                      availableCoupon.maximumDiscountAmount;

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
                                        className="group flex w-full items-center justify-between rounded-2xl border border-brand-border bg-brand-cream px-3 py-2.5 text-left transition-all"
                                      >
                                        <div className="flex items-center gap-2.5">
                                          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-[11px] font-black text-brand-forest">
                                            SAVE
                                          </span>

                                          <div>
                                            <span className="block text-xs font-black text-brand-forest">
                                              {availableCoupon.code}
                                            </span>
                                            <span className="mt-0.5 block text-[11px] text-brand-muted">
                                              {availableCoupon.discountType?.toUpperCase() ===
                                              "PERCENTAGE"
                                                ? `${availableCoupon.discountValue}% off`
                                                : `₹${availableCoupon.discountValue ?? availableCoupon.discount ?? 0} off`}
                                            </span>
                                            <span className="mt-0.5 block text-[11px] text-brand-muted">
                                              {minimumOrderAmount
                                                ? `Min order: ₹${minimumOrderAmount}`
                                                : "No min order"}
                                              {maxDiscountAmount
                                                ? ` • Max save: ₹${maxDiscountAmount}`
                                                : ""}
                                            </span>
                                          </div>
                                        </div>

                                        <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-brand-forest transition-colors">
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
                              {coupons.map((availableCoupon) => {
                                const minimumOrderAmount =
                                  availableCoupon.minOrderAmount ??
                                  availableCoupon.minimumOrderAmount;
                                const maxDiscountAmount =
                                  availableCoupon.maxDiscount ??
                                  availableCoupon.maximumDiscountAmount;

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
                                    className="group flex w-full items-center justify-between rounded-2xl border border-brand-border bg-brand-cream px-3 py-2.5 text-left shadow-sm transition-all "
                                  >
                                    <div className="flex items-center gap-2.5">
                                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-[11px] font-black text-brand-forest">
                                        SAVE
                                      </span>

                                      <div>
                                        <span className="block text-xs font-black text-brand-forest">
                                          {availableCoupon.code}
                                        </span>
                                        <span className="mt-0.5 block text-[11px] text-brand-muted">
                                          {availableCoupon.discountType?.toUpperCase() ===
                                          "PERCENTAGE"
                                            ? `${availableCoupon.discountValue}% off`
                                            : `₹${availableCoupon.discountValue ?? availableCoupon.discount ?? 0} off`}
                                        </span>
                                        <span className="mt-0.5 block text-[11px] text-brand-muted">
                                          {minimumOrderAmount
                                            ? `Min order: ₹${minimumOrderAmount}`
                                            : "No min order"}
                                          {maxDiscountAmount
                                            ? ` • Max save: ₹${maxDiscountAmount}`
                                            : ""}
                                        </span>
                                      </div>
                                    </div>

                                    <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-brand-forest transition-colors">
                                      Apply
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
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
                            className="h-11 min-w-0 flex-1 rounded-2xl border border-brand-border bg-white/90 px-3.5 text-xs font-medium text-brand-charcoal shadow-inner shadow-[#eef5ef] outline-none transition-all placeholder:text-brand-muted "
                          />

                          <Button
                            onClick={() => applyCoupon()}
                            variant="forest"
                            className="h-11 rounded-2xl px-4 text-xs font-bold shadow-sm"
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
                </Button>

                {/* Security */}

                <div className="mt-3 flex items-center justify-center gap-2 text-[11px] text-muted-foreground">
                  <FaShieldAlt size={12} className="text-brand-forest" />

                  <span>Safe & secure payments. Easy returns.</span>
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
