export function PieSliceTooltip({ label, color, value, total, detail }: {
  label: string;
  color: string;
  value: number;
  total: number;
  detail: string;
}) {
  return (
    <div className="max-w-48 rounded-xl border border-line bg-white px-4 py-3 text-sm text-slate-600 shadow-lg" role="status">
      <p className="flex items-center gap-1.5 font-medium">
        <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        <span className="min-w-0 break-words">{label}</span>
      </p>
      <p className="my-0.5 text-2xl font-semibold tabular-nums text-ink">{(value / total * 100).toFixed(1)}%</p>
      <p>{detail}</p>
    </div>
  );
}
