export function BookingCountsTooltip({ label, counts }: {
  label: string;
  counts: { cancelled: number; no_show: number; room_nights: number };
}) {
  return (
    <div className="rounded-xl border border-line bg-white px-4 py-3 text-sm text-slate-600 shadow-lg" role="status">
      <p className="font-medium">{label}</p>
      <div className="mt-1.5 space-y-1 tabular-nums">
        <p className="text-red-700">
          <strong>{counts.cancelled.toLocaleString()}</strong> cancelled {counts.cancelled === 1 ? "reservation" : "reservations"}
        </p>
        <p className="text-amber-700">
          <strong>{counts.no_show.toLocaleString()}</strong> no-show {counts.no_show === 1 ? "reservation" : "reservations"}
        </p>
        <p className="text-blue-700">
          <strong>{counts.room_nights.toLocaleString()}</strong> room {counts.room_nights === 1 ? "night" : "nights"}
        </p>
      </div>
    </div>
  );
}
