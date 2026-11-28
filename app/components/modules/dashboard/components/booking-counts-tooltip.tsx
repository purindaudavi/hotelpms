type BookingCounts = { cancelled: number; no_show: number; room_nights: number };

export function BookingCountsTooltip({ label, counts, colors }: {
  label: string;
  counts: BookingCounts;
  colors?: Record<keyof BookingCounts, string>;
}) {
  return (
    <div className="rounded-xl border border-line bg-white px-4 py-3 text-sm text-slate-600 shadow-lg" role="status">
      <p className="font-medium">{label}</p>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <p className={colors ? undefined : "text-red-700"} style={{ color: colors?.cancelled }}>
          <strong>{counts.cancelled.toLocaleString()}</strong> cancelled {counts.cancelled === 1 ? "reservation" : "reservations"}
        </p>
        <p className={colors ? undefined : "text-amber-700"} style={{ color: colors?.no_show }}>
          <strong>{counts.no_show.toLocaleString()}</strong> no-show {counts.no_show === 1 ? "reservation" : "reservations"}
        </p>
        <p className={colors ? undefined : "text-blue-700"} style={{ color: colors?.room_nights }}>
          <strong>{counts.room_nights.toLocaleString()}</strong> room {counts.room_nights === 1 ? "night" : "nights"}
        </p>
      </div>
    </div>
  );
}
