import type { ReactNode } from "react";

// Shared typography, spacing and surface styling for dashboard chart tooltips.
export function ChartTooltipFrame({ label, children }: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line bg-white px-2 py-1 text-xs text-slate-600 shadow-lg" role="status">
      <p className="font-medium">{label}</p>
      {children}
    </div>
  );
}

export function ChartMetricTooltip({ label, value, children }: {
  label: string;
  value: string;
  children?: ReactNode;
}) {
  return (
    <ChartTooltipFrame label={label}>
      <p className="my-0.5 text-2xl font-semibold tabular-nums text-ink">{value}</p>
      {children}
    </ChartTooltipFrame>
  );
}
