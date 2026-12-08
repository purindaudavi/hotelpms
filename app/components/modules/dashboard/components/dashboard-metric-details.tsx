import { CreditCard } from "lucide-react";
import type { DashboardSummary } from "@/app/lib/dashboard-api";
import { DashboardMetricCard } from "./dashboard-controls";

type RevenueToDate = DashboardSummary["overview"]["revenue_to_date"];

const monthName = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });
const percent = new Intl.NumberFormat("en-LK", { maximumFractionDigits: 1 });

export function formatMetricPercent(value: number) {
  return percent.format(value) + "%";
}

export function MetricProgress({ value, total }: { value: number; total: number }) {
  if (total <= 0) return null;
  const percentage = Math.min(100, Math.max(0, value / total * 100));
  return (
    <div aria-hidden="true" className="mb-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
      <div className="h-full rounded-full property-accent-bg" style={{ width: percentage + "%" }} />
    </div>
  );
}

export function MetricMoney({ currency, amount }: { currency: string; amount: string }) {
  return <><span className="text-xs tracking-normal sm:text-base">{currency}</span> {amount}</>;
}

export function RevenueMetricCard({ title, currency, revenue, fallbackValue, fallbackDetail }: {
  title: string;
  currency: string;
  revenue?: RevenueToDate;
  fallbackValue: number;
  fallbackDetail: string;
}) {
  const amount = revenue?.current ?? fallbackValue;
  return (
    <DashboardMetricCard
      title={title}
      value={<MetricMoney currency={currency} amount={amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} />}
      icon={<CreditCard />}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <span>{revenue ? "Month to date" : fallbackDetail}</span>
        {revenue && <RevenueComparison revenue={revenue} />}
      </div>
    </DashboardMetricCard>
  );
}

function RevenueComparison({ revenue }: { revenue: NonNullable<RevenueToDate> }) {
  const month = monthName.format(new Date(revenue.previous_month + "-01T00:00:00Z"));
  const comparison = "Compared with the same period in " + month;
  if (revenue.previous <= 0) {
    return <span title={comparison}>No prior revenue</span>;
  }

  const change = Math.round((revenue.current - revenue.previous) / revenue.previous * 1000) / 10;
  const direction = change > 0 ? "text-emerald-700" : change < 0 ? "text-rose-700" : "";

  return (
    <span className={"font-semibold tabular-nums " + direction} title={comparison}>
      {change !== 0 && <>
        <span aria-hidden="true">{change > 0 ? "\u25b2 " : "\u25bc "}</span>
        <span className="sr-only">{change > 0 ? "Up " : "Down "}</span>
      </>}
      {formatMetricPercent(Math.abs(change))} vs {month}
    </span>
  );
}
