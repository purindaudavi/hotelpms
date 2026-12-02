import type { Reservation } from "@/app/data/pms-data";

export function OnlinePaymentNotice({ booking }: { booking: Reservation }) {
  const payment = booking.websitePayment;
  if (!payment) return null;
  if (payment.needs_review) return <span role="status" className="mt-1 block text-xs font-semibold text-red-600 dark:text-red-400">Online payment needs review — check Activity Logs and gateway evidence. Do not automatically rebook.</span>;
  if (payment.status === "expired") return <span className="mt-1 block text-xs text-slate-500">Payment deadline passed · room hold released</span>;
  if (payment.status !== "pending") return null;
  return <span role="status" className="mt-1 block text-xs font-semibold text-amber-700 dark:text-amber-300">
    Awaiting online payment · until {new Date(payment.expires_at).toLocaleString()}
  </span>;
}
