"use client";

import axios from "axios";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { FiArrowLeft, FiCheck } from "react-icons/fi";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "react-toastify";
import { formatDeliveryRange, formatOrderNumber } from "@/lib/deliveryDisplay";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
type Item = {
  productName?: string;
  subProductName?: string;
  variantName?: string;
  quantity?: number;
  pricePerUnit?: number | string;
  totalPrice?: number | string;
};
type Shipment = {
  shipmentNumber: number;
  deliveryDate: string | null;
  deliveryStartTime: string | null;
  deliveryEndTime: string | null;
  items: Array<{ productName: string; quantity: number }>;
};
type Order = {
  orderNumber: string;
  createdAt?: string;
  status: string;
  finalAmount: number | string;
  subTotal?: number | string;
  couponDiscountAmount?: number | string;
  referralDiscountAmount?: number | string;
  totalDiscountAmount?: number | string;
  deliveryCharges?: number | string;
  paymentMethod?: string;
  paymentStatus?: string;
  orderItems?: Item[];
  shipments?: Shipment[];
  coupon?: { code?: string } | null;
  cancellationRequests?: Array<{
    id: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    reason?: string | null;
  }>;
  address?: {
    recipientName?: string;
    recipientMobile?: string;
    addressLine1?: string;
    addressLine2?: string;
    landmark?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  orderStatusHistory?: Array<{ status: string; createdAt: string }>;
};
const money = (value: number | string | undefined) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value ?? 0));
const date = (value?: string | null) =>
  value
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(
        new Date(value),
      )
    : "Schedule pending";
const dateTime = (value?: string) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata",
      }).format(new Date(value))
    : "";

function DetailSkeleton() {
  return (
    <main className="shop-page">
      <div className="shop-wrap py-10" role="status" aria-label="Loading order details">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-3 h-4 w-64" />
        <div className="mt-8 rounded-3xl border border-brand-border bg-white p-6">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="mt-6 h-20 w-full rounded-xl" />
          <Skeleton className="mt-4 h-40 w-full rounded-xl" />
        </div>
      </div>
    </main>
  );
}

export default function OrderDetailsPage() {
  const params = useParams<{ orderId: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await axios.get(`${API_URL}/orders/${params.orderId}`, {
          withCredentials: true,
          signal: controller.signal,
        });
        if (!response.data?.data) throw new Error("Order not found.");
        setOrder(response.data.data as Order);
      } catch (cause) {
        if (controller.signal.aborted) return;
        const message = axios.isAxiosError(cause)
          ? cause.response?.data?.message
          : cause instanceof Error
            ? cause.message
            : undefined;
        setError(message ?? "Unable to load this order.");
        toast.error(message ?? "Unable to load this order.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    if (params.orderId) void load();
    return () => controller.abort();
  }, [params.orderId]);
  if (loading) return <DetailSkeleton />;
  if (!order)
    return (
      <main className="shop-page">
        <div className="shop-wrap py-16 text-center">
          <h1 className="text-xl font-bold">Order unavailable</h1>
          <p className="mt-2 text-sm font-medium text-[#555B56]">{error}</p>
          <Link
            href="/orders"
            className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-gold px-5 text-sm font-semibold"
          >
            <FiArrowLeft /> Back to My Orders
          </Link>
        </div>
      </main>
    );
  const couponDiscount = Number(order.couponDiscountAmount ?? 0);
  const referralDiscount = Number(order.referralDiscountAmount ?? 0);
  return (
    <main className="shop-page">
      <div className="shop-wrap py-8 sm:py-10">
        <Link
          href="/orders"
          className="inline-flex items-center gap-2 text-sm font-semibold text-brand-forest"
        >
          <FiArrowLeft /> My Orders
        </Link>
        <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="shop-kicker">Order details</p>
            <h1 className="mt-2 text-2xl font-bold text-brand-charcoal sm:text-3xl">
              {formatOrderNumber(order.orderNumber)}
            </h1>
            <p className="mt-2 text-sm font-medium text-[#555B56]">
              Placed {dateTime(order.createdAt)}
            </p>
          </div>
          <span className="rounded-full bg-accent px-3 py-1.5 text-xs font-bold capitalize text-brand-forest">
            {order.status.replaceAll("_", " ")}
          </span>
        </div>
        <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(18rem,.8fr)]">
          <section className="space-y-5">
            <div className="rounded-2xl border border-brand-border bg-white p-5">
              <h2 className="text-lg font-bold">Items in your order</h2>
              <div className="mt-4 divide-y divide-brand-border">
                {(order.orderItems ?? []).map((item, index) => (
                  <div
                    className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                    key={index}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-brand-charcoal">
                        {item.productName ?? "Product"}
                      </p>
                      {item.subProductName && (
                        <p className="mt-1 text-sm font-medium text-[#555B56]">
                          {item.subProductName}
                        </p>
                      )}
                      {item.variantName && (
                        <p className="mt-1 text-sm font-medium text-[#555B56]">
                          {item.variantName} · Qty: {item.quantity ?? 1}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-semibold">{money(item.pricePerUnit)}</p>
                      <p className="mt-1 text-sm font-medium text-[#555B56]">
                        Total {money(item.totalPrice)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {order.shipments?.length ? (
              <div className="rounded-2xl border border-brand-border bg-white p-5">
                <h2 className="text-lg font-bold">Delivery schedule</h2>
                <div className="mt-4 space-y-3">
                  {order.shipments.map((shipment) => (
                    <div
                      className="rounded-xl border border-brand-border bg-brand-cream/50 p-4"
                      key={shipment.shipmentNumber}
                    >
                      {order.shipments && order.shipments.length > 1 && (
                        <p className="font-semibold">Shipment {shipment.shipmentNumber}</p>
                      )}
                      <p className="mt-1 text-sm font-semibold text-[#555B56]">
                        {date(shipment.deliveryDate)}
                        {shipment.deliveryStartTime
                          ? `, ${formatDeliveryRange(shipment.deliveryStartTime, shipment.deliveryEndTime)}`
                          : ""}
                      </p>
                      {shipment.items.map((item, index) => (
                        <p className="mt-1 text-sm font-medium text-[#555B56]" key={index}>
                          {item.productName} × {item.quantity}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
          <aside className="space-y-5">
            <div className="rounded-2xl border border-brand-border bg-white p-5">
              <h2 className="text-lg font-bold">Payment Summary</h2>
              <dl className="mt-4 space-y-3 text-sm font-medium text-[#555B56]">
                <div className="flex justify-between">
                  <dt>Subtotal</dt>
                  <dd>{money(order.subTotal)}</dd>
                </div>
                {order.coupon?.code && couponDiscount > 0 && (
                  <div className="flex justify-between">
                    <dt>Coupon Applied</dt>
                    <dd className="font-semibold text-brand-forest">{order.coupon.code}</dd>
                  </div>
                )}
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-brand-forest">
                    <dt>Coupon Discount</dt>
                    <dd>-{money(couponDiscount)}</dd>
                  </div>
                )}
                {referralDiscount > 0 && (
                  <div className="flex justify-between text-brand-forest">
                    <dt>Referral Discount</dt>
                    <dd>-{money(referralDiscount)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt>Delivery Fee</dt>
                  <dd>{money(order.deliveryCharges)}</dd>
                </div>
                <div className="flex justify-between border-t border-brand-border pt-3 text-base font-bold text-brand-charcoal">
                  <dt>Total Payable</dt>
                  <dd className="text-brand-forest">{money(order.finalAmount)}</dd>
                </div>
              </dl>
            </div>
            <div className="rounded-2xl border border-brand-border bg-white p-5">
              <h2 className="text-lg font-bold">Payment Details</h2>
              <p className="mt-3 text-sm font-semibold">
                {order.paymentMethod ?? "Cash on Delivery"}
              </p>
              <p className="mt-1 text-sm font-medium text-[#555B56]">
                {order.paymentStatus ?? "Pending"}
              </p>
              {order.paymentStatus === "PAID" && (
                <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-forest">
                  <FiCheck /> Paid
                </p>
              )}
            </div>
            {order.address && (
              <div className="rounded-2xl border border-brand-border bg-white p-5">
                <h2 className="text-lg font-bold">Delivery Address</h2>
                <p className="mt-3 text-sm font-medium leading-6 text-[#555B56]">
                  {[
                    order.address.recipientName,
                    order.address.recipientMobile,
                    order.address.addressLine1,
                    order.address.addressLine2,
                    order.address.landmark,
                    order.address.city,
                    order.address.state,
                    order.address.pincode,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
