"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DailyOccupancy, DashboardSummary } from "@/app/lib/dashboard-api";

type Trend = DashboardSummary["occupancy_trend"];
const blue = "#0284c7";
const slate = "#94a3b8";
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

function average(points: DailyOccupancy[]) {
  const capacity = points.reduce((sum, day) => sum + day.total_rooms, 0);
  const sold = points.reduce((sum, day) => sum + day.occupied_rooms, 0);
  return capacity ? Math.min(100, sold / capacity * 100) : null;
}

function DayTooltip({ day, week }: { day: Trend[number]; week: boolean }) {
  const previous = day.previous;
  const difference = previous ? day.occupied_rooms - previous.occupied_rooms : 0;
  return (
    <div className="rounded-xl border border-line bg-white px-2 py-1 text-xs text-slate-600 shadow-lg" role="status">
      <p className="font-medium">{fullDate.format(Date.parse(day.date))}</p>
      <p className="my-0.5 text-2xl font-semibold tabular-nums text-ink">{day.occupancy.toFixed(1)}%</p>
      <p>{day.occupied_rooms}/{day.total_rooms} rooms sold</p>
      {previous && previous.total_rooms > 0 && (
        <p className="mt-1 text-xs text-slate-500">
          {difference > 0 ? "▲ +" : difference < 0 ? "▼ −" : ""}{Math.abs(difference)} {Math.abs(difference) === 1 ? "room" : "rooms"} vs {week ? "last " + weekday.format(Date.parse(previous.date)) : shortDate.format(Date.parse(previous.date))}
        </p>
      )}
    </div>
  );
}

export function OccupancyAreaChart({ data, asOf }: { data: Trend; asOf: string }) {
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  // On phones a tapped day's pop-up stays open; a tap anywhere outside the chart closes it.
  const plotRef = useRef<HTMLDivElement>(null);
  const [tipAllowed, setTipAllowed] = useState(true);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (!plotRef.current?.contains(event.target as Node)) setTipAllowed(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  const currentAverage = average(data);
  if (currentAverage === null) {
    return <div className="grid h-full place-items-center text-sm text-slate-500">No sellable rooms in this date range</div>;
  }

  const week = data.length === 7;
  const comparison = week ? "last week" : "previous period";
  const previous = data.flatMap((day) => day.previous ? [day.previous] : []);
  const previousAverage = previous.length === data.length ? average(previous) : null;
  const delta = previousAverage === null ? null : Number((currentAverage - previousAverage).toFixed(1));
  const today = data.find((day) => day.date === asOf);
  const peak = data.reduce((best, day) => day.occupancy >= best.occupancy ? day : best);
  const peakOnRight = data.indexOf(peak) >= data.length / 2;

  const seriesAnimation = {
    isAnimationActive: data.length > 1 ? "auto" : false,
    animationDuration: 850,
    animationEasing: "ease-out"
  } as const;

  return (
    <div className="flex h-full min-w-0 flex-col">
      {delta !== null && (
        <p className={`text-right text-sm font-medium tabular-nums ${delta > 0 ? "text-emerald-700" : delta < 0 ? "text-rose-700" : "text-slate-500"}`}>
          {delta > 0 ? "▲ " : delta < 0 ? "▼ " : ""}{Math.abs(delta).toFixed(1)} pts vs {comparison}
        </p>
      )}
      <div ref={plotRef} className="min-h-0 flex-1" onPointerEnter={() => setTipAllowed(true)} onPointerDown={() => setTipAllowed(true)}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} accessibilityLayer title="Daily occupancy trend" margin={{ top: 23, right: 24, left: 0, bottom: 4 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.24} />
                <stop offset="100%" stopColor="#94a3b8" stopOpacity={0.06} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="rgb(var(--theme-line-rgb))" strokeDasharray="4 6" />
            <XAxis dataKey="date" scale="point" type="category" interval="preserveStartEnd" minTickGap={18}
              tickFormatter={(date: string) => (data.length <= 7 ? weekday : shortDate).format(Date.parse(date))}
              axisLine={false} tickLine={false} tickMargin={10} tick={{ fill: "#64748b", fontSize: 12 }} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} width={50} tickMargin={8}
              tickFormatter={(value: number) => value + "%"} axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 12 }} />
            <Area type="monotone" dataKey="occupancy" fill={`url(#${gradientId})`} fillOpacity={1}
              stroke="none" activeDot={false} tooltipType="none" {...seriesAnimation} />
            {previousAverage !== null && (
              <Line type="monotone" dataKey="previous.occupancy" name={week ? "Last week" : "Previous period"}
                stroke={slate} strokeWidth={1.7} strokeDasharray="4 5" dot={data.length === 1}
                activeDot={false} {...seriesAnimation} />
            )}
            <Line type="monotone" dataKey="occupancy" name="Occupancy" stroke={blue} strokeWidth={2.8}
              className="[&_.recharts-line-curve]:drop-shadow-[0_2px_3px_rgba(2,132,199,0.24)]"
              dot={data.length <= 14 && { r: 3.8, fill: "var(--theme-panel)", strokeWidth: 2.1 }}
              activeDot={{ r: 6, fill: blue, stroke: "var(--theme-panel)", strokeWidth: 2.5 }} {...seriesAnimation} />
            {peak.occupancy > 0 && (
              <ReferenceDot zIndex={700} x={peak.date} y={peak.occupancy} r={6} shape={({ cx = 0, cy = 0 }) => (
                <g>
                  <circle cx={cx} cy={cy} r={6} fill={blue} stroke="var(--theme-panel)" strokeWidth={2.4} />
                  <text x={cx + (peakOnRight ? -6 : 6)} y={cy - 14} textAnchor={peakOnRight ? "end" : "start"}
                    fill="var(--foreground)" fontSize={12} fontWeight={600}>Peak {peak.occupancy.toFixed(1)}%</text>
                </g>
              )} />
            )}
            <Tooltip cursor={false} isAnimationActive={false} position={{ y: -60 }} active={tipAllowed ? undefined : false}
              content={({ active, activeIndex }) => {
                const day = activeIndex == null ? undefined : data[Number(activeIndex)];
                return active && day ? <DayTooltip day={day} week={week} /> : null;
              }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-line pt-3 text-xs text-slate-600 sm:text-sm">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="w-4 rounded border-t-[3px] border-sky-600" />Occupancy</span>
          {previousAverage !== null && <span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="w-4 border-t-2 border-dashed border-slate-400" />{week ? "Last week" : "Previous period"}</span>}
        </div>
        <div className="flex items-center gap-2 tabular-nums">
          <span>{week ? "Week avg" : "Period avg"} <strong className="font-semibold text-ink">{currentAverage.toFixed(1)}%</strong></span>
          {today && <><span aria-hidden="true" className="text-slate-400">·</span><span>Today {today.occupied_rooms}/{today.total_rooms}</span></>}
        </div>
      </div>
    </div>
  );
}
