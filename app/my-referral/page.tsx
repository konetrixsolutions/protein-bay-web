"use client";

import axios from "axios";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ComponentType } from "react";
import {
  FiArrowRight,
  FiCheck,
  FiCopy,
  FiGift,
  FiLink,
  FiShare2,
  FiUsers,
  FiCreditCard,
} from "react-icons/fi";
import { toast } from "react-toastify";
import { Skeleton } from "@/components/ui/skeleton";
import { openTrustedExternalUrl } from "@/lib/safeNavigation";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
type Activity = {
  id: string | number;
  name: string;
  mobile: string;
  amount: number;
  status: string;
  redeemedAt?: string | null;
};
type Redemption = {
  id: string;
  amount: number;
  paymentMethod: string;
  status: string;
  requestedAt?: string;
  processedAt?: string | null;
  upiId?: string;
  accountNumber?: string;
};
type Dashboard = {
  referralCode?: string;
  totalReferralBonus?: number;
  availableRedeemBonus?: number;
  totalReferralMembers?: number;
  totalAvailableMembers?: number;
  referralActivity?: Array<Record<string, unknown>>;
};
const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
const date = (value?: string | null) =>
  value
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(
        new Date(value),
      )
    : "—";
const statusLabel = (status: string) =>
  status === "ELIGIBLE"
    ? "Available"
    : status === "REDEEMED"
      ? "Redeemed"
      : status === "PENDING"
        ? "Pending"
        : status.charAt(0) + status.slice(1).toLowerCase();

export default function MyReferralsPage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [method, setMethod] = useState<"UPI" | "BANK">("UPI");
  const [upi, setUpi] = useState("");
  const [holder, setHolder] = useState("");
  const [account, setAccount] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [referralResponse, historyResponse] = await Promise.all([
        axios.get(`${API_URL}/referrals`, { withCredentials: true }),
        axios.get(`${API_URL}/referrals/redemption-history`, { withCredentials: true }),
      ]);
      setDashboard(referralResponse.data?.data ?? {});
      const history = historyResponse.data?.data;
      setRedemptions(
        Array.isArray(history) ? history : (history?.history ?? history?.redemptions ?? []),
      );
    } catch (cause) {
      setError(
        axios.isAxiosError(cause)
          ? (cause.response?.data?.message ?? "Unable to load your referral dashboard.")
          : "Unable to load your referral dashboard.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);
  const activities: Activity[] = useMemo(
    () =>
      (dashboard?.referralActivity ?? []).map((item, index) => ({
        id: String(item.id ?? index),
        name: String(item.referredName ?? item.name ?? "Customer"),
        mobile: String(item.mobile ?? ""),
        amount: Number(item.bonusAmount ?? item.bonus ?? item.amount ?? 0),
        status: String(item.status ?? "PENDING"),
        redeemedAt: item.redeemedAt ? String(item.redeemedAt) : null,
      })),
    [dashboard],
  );
  const code = dashboard?.referralCode ?? "";
  const available = Number(dashboard?.availableRedeemBonus ?? 0);
  const total = Number(dashboard?.totalReferralBonus ?? 0);
  const withdrawn = redemptions
    .filter((item) => item.status === "APPROVED")
    .reduce((sum, item) => sum + Number(item.amount ?? 0), 0);
  const link =
    typeof window !== "undefined" && code
      ? `${window.location.origin}/auth/signup?referralCode=${encodeURIComponent(code)}`
      : "";
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied.`);
    } catch {
      toast.error(`Unable to copy ${label.toLowerCase()}.`);
    }
  }
  async function shareWhatsApp() {
    if (!link) return;
    const shareUrl = new URL("https://wa.me/");
    shareUrl.searchParams.set("text", `Join ProteinBay with my referral code ${code}: ${link}`);
    openTrustedExternalUrl(shareUrl.href, "https://wa.me");
  }
  async function withdraw(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const payload =
        method === "UPI"
          ? { amount: available, paymentMethod: "UPI", upiId: upi.trim() }
          : {
              amount: available,
              paymentMethod: "BANK",
              accountHolderName: holder.trim(),
              accountNumber: account.trim(),
              ifscCode: ifsc.trim().toUpperCase(),
            };
      await axios.post(`${API_URL}/referrals/redemptions`, payload, { withCredentials: true });
      toast.success("Withdrawal request submitted for admin approval.");
      setShowWithdraw(false);
      setUpi("");
      setHolder("");
      setAccount("");
      setIfsc("");
      await load();
    } catch (cause) {
      toast.error(
        axios.isAxiosError(cause)
          ? (cause.response?.data?.message ?? "Unable to submit withdrawal request.")
          : "Unable to submit withdrawal request.",
      );
    } finally {
      setSubmitting(false);
    }
  }
  if (loading)
    return (
      <main className="shop-page">
        <div className="shop-wrap space-y-6 py-8 sm:py-10">
          <Skeleton className="h-36 rounded-3xl" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton className="h-28 rounded-2xl" key={i} />
            ))}
          </div>
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </main>
    );
  if (error)
    return (
      <main className="shop-page">
        <div className="shop-wrap py-16 text-center">
          <h1 className="text-2xl font-bold">Referral dashboard unavailable</h1>
          <p className="mt-2 text-sm font-medium text-[#555B56]">{error}</p>
          <button
            onClick={() => void load()}
            className="mt-5 rounded-xl bg-brand-gold px-5 py-3 text-sm font-semibold"
          >
            Try again
          </button>
        </div>
      </main>
    );
  return (
    <main className="shop-page">
      <div className="shop-wrap space-y-6 py-8 sm:py-10">
        <section className="relative overflow-hidden rounded-3xl border border-brand-border bg-[#F4FBF4] p-6 shadow-sm sm:p-8">
          <div className="absolute -right-16 -top-20 size-56 rounded-full bg-brand-gold/15" />
          <div className="relative grid gap-7 lg:grid-cols-[1.2fr_.8fr] lg:items-center">
            <div>
              <p className="shop-kicker">Referral rewards</p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-brand-charcoal sm:text-4xl">
                Share the good stuff. Earn rewards.
              </h1>
              <p className="mt-3 max-w-xl text-base font-medium leading-7 text-[#424944]">
                Invite friends to ProteinBay and your reward becomes available when the existing
                qualifying-order conditions are met.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  onClick={() => void copy(code, "Referral code")}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-forest px-4 text-sm font-semibold text-white"
                >
                  <FiCopy /> Copy code
                </button>
                <button
                  onClick={() => void shareWhatsApp()}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-brand-forest px-4 text-sm font-semibold text-brand-forest"
                >
                  <FiShare2 /> Share on WhatsApp
                </button>
                {typeof navigator !== "undefined" && "share" in navigator && (
                  <button
                    onClick={() =>
                      void navigator.share({
                        title: "ProteinBay referral",
                        text: `Use my ProteinBay referral code ${code}`,
                        url: link,
                      })
                    }
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-brand-border bg-white px-4 text-sm font-semibold"
                  >
                    <FiLink /> Share
                  </button>
                )}
              </div>
            </div>
            <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-[.15em] text-[#68736D]">
                Your referral code
              </p>
              <p className="mt-2 text-3xl font-bold tracking-[.16em] text-brand-forest">
                {code || "—"}
              </p>
              <button
                onClick={() => void copy(code, "Referral code")}
                className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand-forest"
              >
                <FiCopy /> Copy referral code
              </button>
              {link && (
                <button
                  onClick={() => void copy(link, "Referral link")}
                  className="mt-3 flex max-w-full items-center gap-2 text-left text-sm font-medium text-[#424944]"
                >
                  <FiLink className="shrink-0 text-brand-forest" />
                  <span className="truncate">{link}</span>
                </button>
              )}
            </div>
          </div>
        </section>
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["Total Referrals", dashboard?.totalReferralMembers ?? activities.length, FiUsers],
              ["Rewards Earned", money(total), FiGift],
              ["Available Balance", money(available), FiCreditCard],
              ["Total Withdrawn", money(withdrawn), FiCheck],
            ] as Array<[string, string | number, ComponentType<{ size?: number }>]>
          ).map(([label, value, Icon]) => (
            <div
              className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm"
              key={String(label)}
            >
              <span className="grid size-10 place-items-center rounded-xl bg-[#EEF8EF] text-brand-forest">
                <Icon />
              </span>
              <p className="mt-4 text-sm font-semibold text-[#68736D]">{label}</p>
              <p className="mt-1 text-2xl font-bold text-brand-charcoal">{value}</p>
            </div>
          ))}
        </section>
        <section className="rounded-2xl border border-brand-border bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold">How it works</h2>
          <div className="mt-5 grid gap-5 md:grid-cols-3">
            {[
              ["01", "Share your code", "Send your referral code to friends."],
              [
                "02",
                "They place a qualifying order",
                "Your friend completes their first eligible purchase.",
              ],
              [
                "03",
                "Your reward unlocks",
                "The reward becomes available under the existing eligibility rules.",
              ],
            ].map(([number, title, body]) => (
              <div className="relative rounded-xl bg-brand-cream/60 p-4" key={number}>
                <span className="text-sm font-bold text-brand-gold">{number}</span>
                <h3 className="mt-2 font-bold">{title}</h3>
                <p className="mt-1 text-sm font-medium leading-6 text-[#555B56]">{body}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="rounded-2xl border border-brand-border bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-border p-6">
            <div>
              <h2 className="text-xl font-bold">Referral activity</h2>
              <p className="mt-1 text-sm font-medium text-[#555B56]">
                Track friends and rewards from your referrals.
              </p>
            </div>
            <span className="rounded-full bg-[#EEF8EF] px-3 py-1.5 text-sm font-semibold text-brand-forest">
              {activities.length} referrals
            </span>
          </div>
          {activities.length === 0 ? (
            <div className="p-12 text-center">
              <FiUsers className="mx-auto size-8 text-brand-forest" />
              <h3 className="mt-3 font-bold">No referrals yet</h3>
              <p className="mt-1 text-sm text-[#555B56]">
                Share your code to start earning rewards.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-brand-cream/50 text-[#555B56]">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Customer</th>
                    <th className="px-6 py-3 font-semibold">Referral date</th>
                    <th className="px-6 py-3 font-semibold">Reward</th>
                    <th className="px-6 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-border">
                  {activities.map((item) => (
                    <tr key={item.id}>
                      <td className="px-6 py-4">
                        <p className="font-semibold">{item.name}</p>
                        <p className="mt-1 text-xs font-medium text-[#68736D]">{item.mobile}</p>
                      </td>
                      <td className="px-6 py-4 text-[#555B56]">{date(item.redeemedAt)}</td>
                      <td className="px-6 py-4 font-bold text-brand-forest">
                        {money(item.amount)}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${item.status === "ELIGIBLE" ? "bg-[#EAF6ED] text-brand-forest" : item.status === "REDEEMED" ? "bg-brand-cream text-[#805B00]" : "bg-amber-50 text-amber-800"}`}
                        >
                          {statusLabel(item.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
          <div className="rounded-2xl border border-brand-border bg-white p-6 shadow-sm">
            <p className="shop-kicker">Withdraw rewards</p>
            <h2 className="mt-2 text-xl font-bold">Available balance</h2>
            <p className="mt-3 text-4xl font-bold text-brand-forest">{money(available)}</p>
            <p className="mt-2 text-sm font-medium leading-6 text-[#555B56]">
              Submit a request using UPI or bank details. Our team reviews and processes payouts
              manually.
            </p>
            <button
              disabled={available <= 0}
              onClick={() => setShowWithdraw(true)}
              className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-gold px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              Withdraw available balance <FiArrowRight />
            </button>
          </div>
          <div className="rounded-2xl border border-brand-border bg-white shadow-sm">
            <div className="border-b border-brand-border p-6">
              <h2 className="text-xl font-bold">Withdrawal history</h2>
            </div>
            {redemptions.length === 0 ? (
              <p className="p-8 text-sm font-medium text-[#555B56]">No withdrawal requests yet.</p>
            ) : (
              <div className="divide-y divide-brand-border">
                {redemptions.map((item) => (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"
                    key={item.id}
                  >
                    <div>
                      <p className="font-semibold">
                        {money(Number(item.amount))} via {item.paymentMethod}
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#555B56]">
                        Requested {date(item.requestedAt)}
                      </p>
                    </div>
                    <span className="rounded-full bg-brand-cream px-3 py-1 text-xs font-bold text-[#805B00]">
                      {statusLabel(item.status)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
        {showWithdraw && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
            <form
              onSubmit={withdraw}
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            >
              <h2 className="text-xl font-bold">Withdraw referral balance</h2>
              <p className="mt-2 text-sm font-medium text-[#555B56]">
                Requesting {money(available)} for manual admin approval.
              </p>
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setMethod("UPI")}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold ${method === "UPI" ? "border-brand-forest text-brand-forest" : "border-brand-border"}`}
                >
                  UPI
                </button>
                <button
                  type="button"
                  onClick={() => setMethod("BANK")}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold ${method === "BANK" ? "border-brand-forest text-brand-forest" : "border-brand-border"}`}
                >
                  Bank account
                </button>
              </div>
              {method === "UPI" ? (
                <input
                  required
                  value={upi}
                  onChange={(event) => setUpi(event.target.value)}
                  placeholder="UPI ID"
                  className="mt-4 h-11 w-full rounded-xl border border-brand-border px-3 text-sm"
                />
              ) : (
                <div className="mt-4 space-y-3">
                  <input
                    required
                    value={holder}
                    onChange={(event) => setHolder(event.target.value)}
                    placeholder="Account holder name"
                    className="h-11 w-full rounded-xl border border-brand-border px-3 text-sm"
                  />
                  <input
                    required
                    value={account}
                    onChange={(event) => setAccount(event.target.value)}
                    placeholder="Account number"
                    className="h-11 w-full rounded-xl border border-brand-border px-3 text-sm"
                  />
                  <input
                    required
                    value={ifsc}
                    onChange={(event) => setIfsc(event.target.value)}
                    placeholder="IFSC code"
                    className="h-11 w-full rounded-xl border border-brand-border px-3 text-sm uppercase"
                  />
                </div>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowWithdraw(false)}
                  className="h-10 rounded-xl border border-brand-border px-4 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  disabled={submitting}
                  className="h-10 rounded-xl bg-brand-forest px-4 text-sm font-semibold text-white"
                >
                  {submitting ? "Submitting..." : "Submit request"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
