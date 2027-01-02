"use client";

import axios from "axios";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FiArrowRight, FiCheck, FiShoppingBag } from "react-icons/fi";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDeliveryRange, formatOrderNumber } from "@/lib/deliveryDisplay";
import { navigateInternal } from "@/lib/safeNavigation";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

type OrderSummary = {
  id: string;
  orderNumber: string;
  finalAmount: number | string;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  orderItems?: Array<{
    productName: string;
    quantity: number;
    deliveryDate: string | null;
    deliverySlotName: string | null;
    deliveryStartTime: string | null;
    deliveryEndTime: string | null;
  }>;
  shipments?: Array<{
    shipmentNumber: number;
    deliveryDate: string | null;
    deliverySlotName: string | null;
    deliveryStartTime: string | null;
    deliveryEndTime: string | null;
    items: Array<{ productName: string; quantity: number }>;
  }>;
};

const formatCurrency = (amount: number | string) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(amount));

const OrderConfirmationPage = () => {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadOrder = async () => {
      if (!params.orderId) return;

      try {
        const response = await axios.get(`${API_URL}/orders/${params.orderId}`, {
          withCredentials: true,
        });
        if (!response.data?.success || !response.data?.data) {
          throw new Error(response.data?.message || "Unable to load order.");
        }
        setOrder(response.data.data as OrderSummary);
      } catch (loadError) {
        const message = axios.isAxiosError(loadError)
          ? loadError.response?.data?.message
          : loadError instanceof Error
            ? loadError.message
            : undefined;
        setError(message || "We couldn't load your order confirmation.");
      } finally {
        setLoading(false);
      }
    };

    void loadOrder();
  }, [params.orderId]);

  if (loading) {
    return (
      <main className="shop-page">
        <div
          className="shop-wrap flex min-h-[60vh] items-center justify-center px-4"
          role="status"
          aria-label="Loading your order confirmation"
        >
          <div className="w-full max-w-2xl rounded-[2rem] border border-brand-border bg-white p-6 sm:p-10">
            <Skeleton className="mx-auto h-16 w-16 rounded-full" />
            <Skeleton className="mx-auto mt-6 h-3 w-32" />
            <Skeleton className="mx-auto mt-4 h-10 w-3/4" />
            <Skeleton className="mx-auto mt-4 h-5 w-5/6" />
            <Skeleton className="mt-8 h-32 w-full rounded-2xl" />
            <Skeleton className="mt-4 h-28 w-full rounded-2xl" />
          </div>
        </div>
      </main>
    );
  }

  if (error || !order) {
    return (
      <main className="shop-page">
        <div className="shop-wrap flex min-h-[60vh] items-center justify-center px-4">
          <div className="max-w-md rounded-3xl border border-brand-border bg-white p-8 text-center shadow-sm">
            <h1 className="text-xl font-bold text-brand-charcoal">
              Order confirmation unavailable
            </h1>
            <p className="mt-2 text-sm text-brand-muted">
              {error || "We couldn't find this order."}
            </p>
            <Link
              href="/home"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-gold px-5 text-sm font-semibold text-brand-charcoal"
            >
              Continue shopping <FiArrowRight size={16} />
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="shop-page">
      <div className="shop-wrap flex min-h-[70vh] items-center justify-center px-4 py-12">
        <section className="w-full max-w-2xl rounded-[2rem] border border-brand-border bg-white p-6 text-center shadow-[0_18px_50px_rgba(35,53,43,0.09)] sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent text-brand-forest">
            <FiCheck size={32} strokeWidth={2.5} />
          </div>
          <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-brand-gold-hover">
            Order confirmed
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-brand-charcoal sm:text-4xl">
            Order placed successfully!
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-base leading-7 text-brand-muted">
            Good things are on their way! Your ProteinBay order is confirmed.
          </p>

          <div className="mt-8 grid gap-3 rounded-2xl border border-brand-border bg-brand-cream/60 p-5 text-left sm:grid-cols-[minmax(0,1.5fr)_minmax(10rem,1fr)]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-muted">
                Order number
              </p>
              <p className="mt-1 break-words text-base font-bold text-brand-charcoal">
                {formatOrderNumber(order.orderNumber)}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-muted">
                Total payable
              </p>
              <p className="mt-1 text-xl font-bold text-brand-forest">
                {formatCurrency(order.finalAmount)}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-muted">
                Payment method
              </p>
              <p className="mt-1 text-sm font-bold text-brand-charcoal">CASH ON DELIVERY</p>
              <p className="mt-1 max-w-sm text-sm leading-6 text-brand-muted">
                Pay when your order arrives at your doorstep.
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-muted">
                Status
              </p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold capitalize text-brand-forest">
                <FiCheck size={15} /> {order.status}
              </p>
            </div>
          </div>
          {order.shipments?.length ? (
            <div className="mt-4 rounded-2xl border border-brand-border bg-brand-cream/60 p-5 text-left">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-muted">
                Delivery schedule
              </p>
              {order.shipments.length > 1 && (
                <p className="mt-1 text-sm font-medium text-[#555B56]">
                  Your order will arrive in {order.shipments.length} shipments.
                </p>
              )}
              <div className="mt-3 space-y-3">
                {order.shipments.map((shipment) => (
                  <div
                    key={shipment.shipmentNumber}
                    className="rounded-xl border border-brand-border bg-white p-3"
                  >
                    {order.shipments && order.shipments.length > 1 && (
                      <p className="font-semibold text-brand-charcoal">
                        Shipment {shipment.shipmentNumber}
                      </p>
                    )}
                    {shipment.deliveryDate && (
                      <p className="mt-1 text-sm font-medium text-[#555B56]">
                        {new Date(shipment.deliveryDate).toLocaleDateString("en-IN", {
                          dateStyle: "medium",
                          timeZone: "Asia/Kolkata",
                        })}
                        {shipment.deliveryStartTime &&
                          `, ${formatDeliveryRange(shipment.deliveryStartTime, shipment.deliveryEndTime)}`}
                      </p>
                    )}
                    <div className="mt-2 text-sm font-medium text-[#555B56]">
                      {shipment.items.map((item, index) => (
                        <p key={`${shipment.shipmentNumber}-${index}`}>
                          {item.productName} × {item.quantity}
                        </p>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            order.orderItems?.some((item) => item.deliveryDate && item.deliverySlotName) && (
              <div className="mt-4 rounded-2xl border border-brand-border bg-brand-cream/60 p-5 text-left">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-muted">
                  Delivery schedule
                </p>
                <div className="mt-2 space-y-2 text-sm text-brand-charcoal">
                  {order.orderItems
                    .filter((item) => item.deliveryDate && item.deliverySlotName)
                    .map((item, index) => (
                      <p
                        key={`${item.productName}-${index}`}
                        className="font-medium text-[#555B56]"
                      >
                        {item.productName} × {item.quantity}:{" "}
                        {new Date(item.deliveryDate as string).toLocaleDateString("en-IN", {
                          dateStyle: "medium",
                          timeZone: "Asia/Kolkata",
                        })}{" "}
                        · {item.deliverySlotName} (
                        {formatDeliveryRange(item.deliveryStartTime, item.deliveryEndTime)})
                      </p>
                    ))}
                </div>
              </div>
            )
          )}

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/home"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-gold px-5 text-sm font-semibold text-brand-charcoal"
            >
              <FiShoppingBag size={16} /> Continue Shopping
            </Link>
            <button
              type="button"
              onClick={() => navigateInternal(router, "/orders", window.location.origin)}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-brand-forest px-5 text-sm font-semibold text-brand-forest transition-colors hover:bg-accent"
            >
              View My Orders <FiArrowRight size={16} />
            </button>
          </div>
        </section>
      </div>
    </main>
  );
};

export default OrderConfirmationPage;
