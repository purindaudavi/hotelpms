import type { ReactNode } from "react";

// Shared layout for Occupancy Trends, Reservation Revenue and Occupancy Performance.
export function ChartMetricTooltip({ label, value, children }: {
  label: string;
  value: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line bg-white px-2 py-1 text-xs text-slate-600 shadow-lg" role="status">
      <p className="font-medium">{label}</p>
      <p className="my-0.5 text-2xl font-semibold tabular-nums text-ink">{value}</p>
      {children}
    </div>
  );
}
