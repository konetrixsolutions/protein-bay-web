"use client";

import axios from "axios";
import { useMemo, useState } from "react";
import { FiX } from "react-icons/fi";
import { toast } from "react-toastify";

const API_URL = process.env.NEXT_PUBLIC_API_URL;
type RequestState = { status: "PENDING" | "APPROVED" | "REJECTED"; reason?: string | null } | null;

export function CancellationRequestAction({ orderId, createdAt, status, request, onUpdated }: { orderId: string; createdAt?: string; status: string; request?: RequestState; onUpdated?: (request: RequestState) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [now] = useState(() => Date.now());
  const eligible = useMemo(() => Boolean(createdAt) && now < new Date(createdAt as string).getTime() + 6 * 60 * 60 * 1000 && ["placed", "confirmed"].includes(status) && !request, [createdAt, now, status, request]);
  if (request?.status === "PENDING") return <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-900"><span className="font-semibold">Cancellation Requested</span><p className="mt-1">Your cancellation request is awaiting admin approval.</p></div>;
  if (request?.status === "REJECTED") return <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">Your cancellation request was declined. Your order remains active.</div>;
  if (!eligible) return null;
  async function submit() { setSubmitting(true); try { const response = await axios.post(`${API_URL}/orders/${orderId}/cancellation-request`, { reason }, { withCredentials: true }); toast.success(response.data?.message ?? "Cancellation request submitted."); setOpen(false); onUpdated?.(response.data?.data ?? { status: "PENDING" }); } catch (error) { toast.error(axios.isAxiosError(error) ? error.response?.data?.message ?? "Unable to submit cancellation request." : "Unable to submit cancellation request."); } finally { setSubmitting(false); } }
  return <><button type="button" onClick={() => setOpen(true)} className="mt-4 inline-flex h-10 items-center justify-center rounded-xl border border-red-300 px-4 text-sm font-semibold text-red-700 hover:bg-red-50">Request Cancellation</button>{open && <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="cancel-title"><div className="w-full max-w-md rounded-2xl border border-brand-border bg-white p-5 shadow-xl"><div className="flex items-start justify-between gap-4"><div><h2 id="cancel-title" className="text-lg font-bold text-brand-charcoal">Request Order Cancellation</h2><p className="mt-2 text-sm font-medium leading-6 text-[#424944]">Would you like to request cancellation of this order? Your request will be reviewed by our team before the order is cancelled.</p></div><button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-brand-cream"><FiX /></button></div><label htmlFor="cancellation-reason" className="mt-5 block text-sm font-semibold text-brand-charcoal">Cancellation Reason</label><textarea id="cancellation-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Tell us why you want to cancel this order" className="mt-2 min-h-28 w-full rounded-xl border border-brand-border bg-brand-cream p-3 text-sm font-medium text-brand-charcoal outline-none placeholder:text-[#5B625D] focus:border-brand-forest focus:ring-2 focus:ring-brand-forest/15" /><div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" disabled={submitting} onClick={() => setOpen(false)} className="h-10 rounded-xl bg-brand-gold px-4 text-sm font-semibold text-brand-charcoal hover:bg-[#C99508] disabled:opacity-60">Keep Order</button><button type="button" disabled={submitting} onClick={() => void submit()} className="h-10 rounded-xl bg-[#C83E4D] px-4 text-sm font-semibold text-white hover:bg-[#AD3040] disabled:opacity-60">{submitting ? "Submitting..." : "Submit Cancellation Request"}</button></div></div></div>}</>;
}
