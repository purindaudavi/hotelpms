import { ChartTooltipFrame } from "./chart-metric-tooltip";

type BookingCounts = { cancelled: number; no_show: number; room_nights: number };

export function BookingCountsTooltip({ label, counts, colors }: {
  label: string;
  counts: BookingCounts;
  colors?: Record<keyof BookingCounts, string>;
}) {
  return (
    <ChartTooltipFrame label={label}>
      <div className="my-0.5 space-y-0.5 tabular-nums">
        <p className={colors ? undefined : "text-red-700"} style={{ color: colors?.cancelled }}>
          <strong className="font-semibold">{counts.cancelled.toLocaleString()}</strong> cancelled {counts.cancelled === 1 ? "reservation" : "reservations"}
        </p>
        <p className={colors ? undefined : "text-amber-700"} style={{ color: colors?.no_show }}>
          <strong className="font-semibold">{counts.no_show.toLocaleString()}</strong> no-show {counts.no_show === 1 ? "reservation" : "reservations"}
        </p>
        <p className={colors ? undefined : "text-blue-700"} style={{ color: colors?.room_nights }}>
          <strong className="font-semibold">{counts.room_nights.toLocaleString()}</strong> room {counts.room_nights === 1 ? "night" : "nights"}
        </p>
      </div>
    </ChartTooltipFrame>
  );
}
