"use client";

import axios from "axios";
import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FiChevronDown,
  FiChevronUp,
  FiEye,
  FiHeadphones,
  FiPackage,
  FiShoppingBag,
} from "react-icons/fi";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "react-toastify";
import { formatDeliveryRange, formatOrderNumber } from "@/lib/deliveryDisplay";
import { requireAuthentication } from "@/lib/authSession";
import { CancellationRequestAction } from "./CancellationRequestAction";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
type Filter = "all" | "active" | "delivered" | "cancelled";
type Item = {
  productName?: string;
  variantName?: string;
  quantity?: number;
  productImageUrl?: string | null;
};
type Shipment = {
  shipmentNumber: number;
  deliveryDate: string | null;
  deliveryStartTime: string | null;
  deliveryEndTime: string | null;
  items: Array<{ productName: string; quantity: number }>;
};
type Order = {
  id: string;
  orderNumber: string;
  createdAt?: string;
  status: string;
  finalAmount: number | string;
  subTotal?: number | string;
  totalDiscountAmount?: number | string;
  deliveryCharges?: number | string;
  paymentMethod?: string;
  paymentStatus?: string;
  orderItems?: Item[];
  shipments?: Shipment[];
  cancellationRequests?: Array<{
    id?: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    reason?: string | null;
  }>;
};
type Detail = Order & {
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
  coupon?: { code?: string };
};

const money = (value: number | string | undefined) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value ?? 0));
const date = (value?: string) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata",
      }).format(new Date(value))
    : "Date unavailable";
const dateOnly = (value?: string | null) =>
  value
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(
        new Date(value),
      )
    : "Schedule pending";
const statusClass = (status: string) =>
  status === "delivered"
    ? "bg-[#EAF6ED] px-4 py-2 text-sm font-bold text-brand-forest"
    : status === "cancelled"
      ? "bg-red-50 px-4 py-2 text-sm font-bold text-red-700"
      : status === "shipped"
        ? "bg-blue-50 px-4 py-2 text-sm font-bold text-blue-700"
        : "bg-[#FFF7DF] px-4 py-2 text-sm font-bold text-[#805B00]";
const matchesFilter = (order: Order, filter: Filter) =>
  filter === "all" ||
  (filter === "active"
    ? !["delivered", "cancelled"].includes(order.status)
    : order.status === filter);

function LoadingOrders() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading orders">
      {Array.from({ length: 3 }, (_, index) => (
        <div className="rounded-2xl border border-brand-border bg-white p-5" key={index}>
          <div className="flex justify-between">
            <div className="space-y-2">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-5 w-48" />
            </div>
            <Skeleton className="h-7 w-20 rounded-full" />
          </div>
          <Skeleton className="mt-6 h-20 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}
function DeliverySchedule({ order }: { order: Order }) {
  const shipments = order.shipments ?? [];
  if (!shipments.length)
    return <p className="text-sm text-brand-muted">Delivery schedule pending.</p>;
  return (
    <div className="space-y-1 text-sm font-medium text-[#555B56]">
      {shipments.length > 1 && (
        <p className="font-semibold text-brand-charcoal">{shipments.length} shipments</p>
      )}
      {shipments.map((shipment) => (
        <p key={shipment.shipmentNumber}>
          {shipments.length > 1 ? `Shipment ${shipment.shipmentNumber}: ` : ""}
          {dateOnly(shipment.deliveryDate)}
          {shipment.deliveryStartTime
            ? `, ${formatDeliveryRange(shipment.deliveryStartTime, shipment.deliveryEndTime)}`
            : ""}
        </p>
      ))}
    </div>
  );
}
function Timeline({ detail }: { detail: Detail }) {
  const stages = ["placed", "delivered"];
  const history = detail.orderStatusHistory ?? [];
  const cancelled = detail.status === "cancelled";
  return (
    <div className="space-y-3">
      {cancelled ? (
        <div className="flex items-start gap-2">
          <span className="grid size-5 place-items-center rounded-full bg-gray-200 text-xs text-gray-700">
            ×
          </span>
          <div>
            <p className="text-sm font-semibold text-gray-700">Cancelled</p>
            {history.find((item) => item.status === "cancelled") && (
              <p className="text-xs font-medium text-[#555B56]">
                {date(history.find((item) => item.status === "cancelled")?.createdAt)}
              </p>
            )}
          </div>
        </div>
      ) : (
        stages.map((stage, index) => {
          const entry = history.find((item) => item.status === stage);
          const complete = Boolean(entry) || index === 0;
          return (
            <div className="flex items-start gap-2" key={stage}>
              <span
                className={`mt-0.5 grid size-5 place-items-center rounded-full border text-[10px] ${complete ? "border-brand-forest bg-brand-forest text-white" : "border-brand-border text-brand-muted"}`}
              >
                {complete ? "✓" : ""}
              </span>
              <div>
                <p
                  className={`text-sm font-semibold ${complete ? "text-brand-charcoal" : "text-[#777D78]"}`}
                >
                  {stage === "placed" ? "Order Placed" : "Delivered"}
                </p>
                {entry && (
                  <p className="text-xs font-medium text-[#555B56]">{date(entry.createdAt)}</p>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, Detail>>({});
  const [detailLoading, setDetailLoading] = useState<string | null>(null);
  const ordersRequestRef = useRef<AbortController | null>(null);
  const orderRefreshesRef = useRef(new Set<string>());
  const loadOrders = useCallback(
    async (showLoading = true) => {
      if (ordersRequestRef.current) return;
      const controller = new AbortController();
      ordersRequestRef.current = controller;
      if (showLoading) setLoading(true);
      try {
        if (!(await requireAuthentication(router, { kind: "navigate", returnTo: "/orders" })))
          return;
        const response = await axios.get(`${API_URL}/orders`, {
          withCredentials: true,
          signal: controller.signal,
        });
        setOrders(Array.isArray(response.data?.data) ? (response.data.data as Order[]) : []);
        setDetails({});
      } catch (error) {
        if (controller.signal.aborted) return;
        toast.error(
          axios.isAxiosError(error)
            ? (error.response?.data?.message ?? "Unable to load your orders.")
            : "Unable to load your orders.",
        );
      } finally {
        if (ordersRequestRef.current === controller) ordersRequestRef.current = null;
        if (showLoading && !controller.signal.aborted) setLoading(false);
      }
    },
    [router],
  );
  const refreshOrder = useCallback(async (orderId: string) => {
    if (orderRefreshesRef.current.has(orderId)) return;
    orderRefreshesRef.current.add(orderId);
    try {
      const response = await axios.get(`${API_URL}/orders/${orderId}`, { withCredentials: true });
      const fresh = response.data?.data as Detail | undefined;
      if (!fresh) return;
      setDetails((current) => ({ ...current, [orderId]: fresh }));
      setOrders((current) =>
        current.map((item) => (item.id === orderId ? { ...item, ...fresh } : item)),
      );
    } catch (error) {
      toast.error(
        axios.isAxiosError(error)
          ? (error.response?.data?.message ?? "Unable to refresh order details.")
          : "Unable to refresh order details.",
      );
    } finally {
      orderRefreshesRef.current.delete(orderId);
    }
  }, []);
  useEffect(() => {
    queueMicrotask(() => void loadOrders());
    return () => ordersRequestRef.current?.abort();
  }, [loadOrders]);
  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState !== "visible") return;
      void loadOrders(false).then(() => {
        if (expanded) void refreshOrder(expanded);
      });
    };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [expanded, loadOrders, refreshOrder]);
  const visible = useMemo(
    () =>
      orders.filter(
        (order) =>
          matchesFilter(order, filter) &&
          order.orderNumber.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
      ),
    [filter, orders, query],
  );
  const count = (value: Filter) => orders.filter((order) => matchesFilter(order, value)).length;
  async function toggle(order: Order) {
    if (expanded === order.id) {
      setExpanded(null);
      return;
    }
    setExpanded(order.id);
    if (details[order.id]) return;
    setDetailLoading(order.id);
    try {
      await refreshOrder(order.id);
    } finally {
      setDetailLoading(null);
    }
  }
  return (
    <main className="shop-page">
      <div className="shop-wrap py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="shop-title">My Orders</h1>
            <p className="mt-2 text-sm font-medium text-[#555B56] sm:text-base">
              Track and manage your orders.
            </p>
          </div>
          {!loading && (
            <span className="rounded-full border border-brand-border bg-white px-4 py-2 text-sm font-semibold text-brand-forest">
              {orders.length} orders
            </span>
          )}
        </div>
        <div className="mt-7 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(["all", "active", "delivered", "cancelled"] as Filter[]).map((value) => (
              <button
                className={`shrink-0 rounded-xl border px-4 py-2 text-sm font-semibold capitalize transition-colors ${filter === value ? "border-brand-forest bg-white text-brand-forest" : "border-brand-border bg-white/70 text-[#555B56] hover:text-brand-forest"}`}
                key={value}
                onClick={() => setFilter(value)}
              >
                {value === "all" ? "All Orders" : value} ({count(value)})
              </button>
            ))}
          </div>
          <input
            aria-label="Search by Order ID"
            className="h-11 w-full rounded-xl border border-brand-border bg-white px-4 text-sm font-medium text-brand-charcoal outline-none transition placeholder:text-[#777D78] focus:border-brand-forest focus:ring-2 focus:ring-brand-forest/15 xl:max-w-xs"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by Order ID"
            value={query}
          />
        </div>
        <div className="mt-6 space-y-4">
          {loading ? (
            <LoadingOrders />
          ) : visible.length === 0 ? (
            <div className="rounded-3xl border border-brand-border bg-white px-6 py-14 text-center">
              <FiPackage className="mx-auto text-brand-forest" size={30} />
              <h2 className="mt-4 text-xl font-bold">
                {orders.length ? "No matching orders" : "No orders yet"}
              </h2>
              <p className="mt-2 text-sm font-medium text-[#555B56]">
                {orders.length
                  ? "Try another filter or order number."
                  : "Your completed purchases will appear here."}
              </p>
              {!orders.length && (
                <Link
                  href="/categories"
                  className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-gold px-5 text-sm font-semibold"
                >
                  <FiShoppingBag /> Continue Shopping
                </Link>
              )}
            </div>
          ) : (
            visible.map((order) => {
              const detail = details[order.id];
              const isOpen = expanded === order.id;
              const items = order.orderItems ?? [];
              return (
                <article
                  className="overflow-hidden rounded-2xl border border-brand-border bg-white shadow-sm"
                  key={order.id}
                >
                  <button
                    className="flex w-full items-center gap-3 p-4 text-left sm:p-5"
                    onClick={() => void toggle(order)}
                    aria-expanded={isOpen}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-brand-forest">
                      <FiPackage size={19} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate text-base text-brand-charcoal">
                        Order #{formatOrderNumber(order.orderNumber)}
                      </strong>
                      <span className="mt-1 block text-sm font-medium text-[#555B56]">
                        Placed on {date(order.createdAt)}
                      </span>
                    </span>
                    <span
                      className={`hidden rounded-lg px-3 py-1.5 text-xs font-semibold capitalize sm:inline-flex ${statusClass(order.status)}`}
                    >
                      {order.status.replaceAll("_", " ")}
                    </span>
                    <span className="shrink-0 font-bold text-brand-charcoal">
                      {money(order.finalAmount)}
                    </span>
                    {isOpen ? (
                      <FiChevronUp className="shrink-0" />
                    ) : (
                      <FiChevronDown className="shrink-0" />
                    )}
                  </button>
                  <div className="px-4 pb-4 sm:px-5">
                    <span
                      className={`inline-flex rounded-lg px-3 py-1.5 text-xs font-semibold capitalize sm:hidden ${statusClass(order.status)}`}
                    >
                      {order.status.replaceAll("_", " ")}
                    </span>
                  </div>
                  {isOpen && (
                    <div className="border-t border-brand-border bg-brand-cream/30 p-4 sm:p-5">
                      <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
                        <div className="min-w-0 flex-1">
                          <h2 className="text-sm font-bold uppercase tracking-wide text-[#555B56]">
                            Ordered products
                          </h2>
                          <div className="mt-3 grid gap-3 sm:grid-cols-3">
                            {items.slice(0, 3).map((item, index) => (
                              <div
                                className="flex items-center gap-3 rounded-xl bg-white p-2"
                                key={index}
                              >
                                {item.productImageUrl ? (
                                  <Image
                                    unoptimized
                                    src={item.productImageUrl}
                                    alt=""
                                    width={56}
                                    height={56}
                                    className="size-14 rounded-lg object-cover"
                                  />
                                ) : (
                                  <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-brand-cream text-brand-forest">
                                    <FiPackage />
                                  </span>
                                )}
                                <div className="min-w-0">
                                  <p className="line-clamp-2 text-xs font-semibold text-brand-charcoal">
                                    {item.productName}
                                  </p>
                                  <p className="mt-1 text-sm font-medium text-[#555B56]">
                                    Qty: {item.quantity ?? 1}
                                  </p>
                                </div>
                              </div>
                            ))}
                            {items.length > 3 && (
                              <div className="grid min-h-14 place-items-center rounded-xl border border-brand-border bg-white px-3 text-xs font-semibold text-brand-forest">
                                +{items.length - 3} More
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col gap-2 sm:flex-row xl:flex-col">
                          <Link
                            href={`/orders/${encodeURIComponent(order.id)}`}
                            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-brand-forest px-4 text-sm font-semibold text-brand-forest"
                          >
                            <FiEye /> View Details
                          </Link>
                          <Link
                            href="/contact-us"
                            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-brand-forest px-4 text-sm font-semibold text-brand-forest"
                          >
                            <FiHeadphones /> Need Help?
                          </Link>
                          <CancellationRequestAction
                            orderId={order.id}
                            createdAt={order.createdAt}
                            status={order.status}
                            request={order.cancellationRequests?.[0] ?? null}
                            onUpdated={(request) => {
                              setOrders((current) =>
                                current.map((item) =>
                                  item.id === order.id
                                    ? { ...item, cancellationRequests: request ? [request] : [] }
                                    : item,
                                ),
                              );
                              void refreshOrder(order.id);
                            }}
                          />
                        </div>
                      </div>
                      {detailLoading === order.id ? (
                        <div className="mt-5 grid gap-3 lg:grid-cols-4">
                          {Array.from({ length: 4 }, (_, index) => (
                            <Skeleton className="h-28 rounded-xl" key={index} />
                          ))}
                        </div>
                      ) : (
                        detail && (
                          <div className="mt-5 grid gap-3 lg:grid-cols-4">
                            <section className="rounded-xl border border-brand-border bg-white p-4">
                              <h3 className="font-semibold">Delivery Address</h3>
                              <p className="mt-3 text-sm font-medium leading-6 text-[#555B56]">
                                {[
                                  detail.address?.recipientName,
                                  detail.address?.recipientMobile,
                                  detail.address?.addressLine1,
                                  detail.address?.addressLine2,
                                  detail.address?.landmark,
                                  detail.address?.city,
                                  detail.address?.state,
                                  detail.address?.pincode,
                                ]
                                  .filter(Boolean)
                                  .join(", ") || "Address unavailable"}
                              </p>
                            </section>
                            <section className="rounded-xl border border-brand-border bg-white p-4">
                              <h3 className="font-semibold">Order Timeline</h3>
                              <div className="mt-3">
                                <Timeline detail={detail} />
                              </div>
                            </section>
                            <section className="rounded-xl border border-brand-border bg-white p-4">
                              <h3 className="font-semibold">Order Summary</h3>
                              <dl className="mt-3 space-y-2 text-sm">
                                <div className="flex justify-between">
                                  <dt>Subtotal</dt>
                                  <dd>{money(detail.subTotal)}</dd>
                                </div>
                                <div className="flex justify-between">
                                  <dt>Delivery Fee</dt>
                                  <dd>{money(detail.deliveryCharges)}</dd>
                                </div>
                                <div className="flex justify-between text-brand-forest">
                                  <dt>Discounts</dt>
                                  <dd>-{money(detail.totalDiscountAmount)}</dd>
                                </div>
                                <div className="flex justify-between border-t border-brand-border pt-2 font-bold">
                                  <dt>Total</dt>
                                  <dd>{money(detail.finalAmount)}</dd>
                                </div>
                              </dl>
                            </section>
                            <section className="rounded-xl border border-brand-border bg-white p-4">
                              <h3 className="font-semibold">Payment Details</h3>
                              <p className="mt-3 text-sm font-semibold">
                                {detail.paymentMethod ?? "Cash on Delivery"}
                              </p>
                              <p className="mt-1 text-sm font-medium text-[#555B56]">
                                {detail.paymentStatus ?? "Pending"}
                              </p>
                            </section>
                          </div>
                        )
                      )}{" "}
                      {detail && (
                        <div className="mt-5 border-t border-brand-border pt-4">
                          <p className="text-sm font-semibold text-brand-charcoal">
                            Delivery schedule
                          </p>
                          <div className="mt-2">
                            <DeliverySchedule order={detail} />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
        <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-brand-border bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-full bg-accent text-brand-forest">
              <FiHeadphones size={20} />
            </span>
            <div>
              <p className="font-semibold text-brand-charcoal">Need help with an order?</p>
              <p className="text-sm font-medium text-[#555B56]">
                Our support team is here to help you.
              </p>
            </div>
          </div>
          <Link
            href="/contact-us"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-brand-forest px-4 text-sm font-semibold text-brand-forest"
          >
            Go to Customer Support →
          </Link>
        </div>
      </div>
    </main>
  );
}
