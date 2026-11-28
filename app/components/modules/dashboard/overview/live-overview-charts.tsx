"use client";

import { TrendingDown, TrendingUp } from "lucide-react";
import { BookingCountsTooltip } from "../components/booking-counts-tooltip";
import { PieSliceTooltip } from "../components/pie-slice-tooltip";

import {
  Area,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

type RoomNightPoint = {
  month: string;
  room_nights: number;
  cancelled: number;
  no_show: number;
};

type RoomNightGroup = {
  label: string;
  room_nights: number;
};

const colors = ["#5ec4e0", "#8980df", "#7acb93", "#ffb84c", "#ff6269", "#64748b"];

export function Gauge({ label, value, bookedRoomNights, totalRoomNights }: {
  label: string;
  value: number;
  bookedRoomNights: number;
  totalRoomNights: number;
}) {
  const clamped = Math.max(0, Math.min(value, 100));
  const status = clamped < 50
    ? { label: "Needs Attention", color: "#ff5141", Icon: TrendingDown }
    : clamped < 80
      ? { label: "On Track", color: "#0ea5a5", Icon: TrendingUp }
      : { label: "High Occupancy", color: "#4db08b", Icon: TrendingUp };

  return (
    <div className="min-w-0 rounded-lg bg-slate-50 p-2 sm:p-4">
      <div className="mb-2 flex min-h-12 flex-col items-start gap-1 sm:min-h-0 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
        <p className="text-xs font-semibold text-slate-700 sm:text-base">{label}</p>
        <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-white px-1.5 py-1 text-[11px] font-semibold leading-tight text-slate-600 shadow-sm sm:px-3 sm:text-xs" title="Below 50%: Needs Attention; 50–79.9%: On Track; 80% and above: High Occupancy. Based on existing bookings.">
          <status.Icon className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" style={{ color: status.color }} aria-hidden="true" />
          {status.label}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-x-5 sm:gap-y-3">
        <div className="relative min-w-0 max-w-60 flex-[1_1_9rem] text-center">
          <svg
            viewBox="0 0 240 120"
            className="block h-auto w-full"
            aria-hidden="true"
          >
            <path
              d="M 25 110 A 95 95 0 0 1 215 110"
              fill="none"
              stroke="currentColor"
              strokeWidth="12"
              strokeLinecap="butt"
              className="text-slate-200"
            />
            <path
              d="M 25 110 A 95 95 0 0 1 215 110"
              fill="none"
              pathLength="100"
              strokeDasharray={`${clamped} 100`}
              stroke="currentColor"
              strokeWidth="12"
              strokeLinecap="butt"
              style={{ color: status.color }}
            />
          </svg>

          <div className="absolute inset-x-0 bottom-[8%] sm:bottom-2">
            <p className="text-base font-semibold leading-none tabular-nums sm:text-2xl" style={{ color: status.color }}>
              {value.toFixed(1)}%
            </p>
            <p className="mt-1 hidden text-xs text-slate-500 sm:block">Occupancy Rate</p>
          </div>
        </div>
        <dl className="grid w-full max-w-full shrink-0 gap-2 text-left sm:w-auto sm:gap-3">
          <div>
            <dt className="text-xs text-slate-500">Booked room nights</dt>
            <dd className="text-sm font-semibold tabular-nums sm:text-base">{bookedRoomNights.toLocaleString("en-LK")}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Total sellable room nights</dt>
            <dd className="text-sm font-semibold tabular-nums sm:text-base">{totalRoomNights.toLocaleString("en-LK")}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

export function PlatformBookingsDonut({ data }: { data: RoomNightGroup[] }) {
  const total = data.reduce((sum, item) => sum + item.room_nights, 0);
  const chartData = data.map((item, index) => ({
    ...item,
    value: total ? (item.room_nights / total) * 100 : 0,
    color: colors[index % colors.length]
  }));

  if (!data.length || total <= 0) {
    return <Empty label="No booking-source room nights for this period" compact />;
  }

  return (
    <OverviewDonutLayout
      label="Total Room Nights"
      total={total}
      totalClassName="text-purple-500"
      chartClassName="xl:h-[250px]"
      details={<Legend data={chartData} />}
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="room_nights"
            nameKey="label"
            cx="50%"
            cy="50%"
            innerRadius="48%"
            outerRadius="68%"
            paddingAngle={data.length > 1 ? 2 : 0}
            label={({ percent }) => `${Math.round(Number(percent ?? 0) * 100)}%`}
            labelLine={{ stroke: "#94a3b8" }}
            stroke="var(--theme-panel)"
            strokeWidth={2}
          >
            {chartData.map((item) => (
              <Cell key={item.label} fill={item.color} />
            ))}
          </Pie>
          <Tooltip
            isAnimationActive={false}
            content={({ active, activeIndex }) => {
              const source = activeIndex == null ? undefined : chartData[Number(activeIndex)];
              return active && source
                ? <PieSliceTooltip label={source.label} color={source.color} value={source.room_nights} total={total} detail={`${source.room_nights.toLocaleString()} room ${source.room_nights === 1 ? "night" : "nights"}`} />
                : null;
            }}
          />
        </PieChart>
      </ResponsiveContainer>
    </OverviewDonutLayout>
  );
}

export function MonthlyRoomNightChart({ data }: { data: RoomNightPoint[] }) {
  const chartData = data.map((item) => ({ ...item, label: formatMonth(item.month) }));

  if (!data.length) {
    return <Empty label="No monthly room-night data" />;
  }

  return (
    <div className="min-h-[310px]">
      <div className="h-[285px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 8, right: 18, left: 12, bottom: 24 }}
          >
            <CartesianGrid stroke="#e8edf4" vertical={false} />
            <XAxis
              dataKey="label"
              tickLine={false}
              tick={{ fill: "#64748b", fontSize: 11 }}
              label={{ value: "Stay month", position: "insideBottom", offset: -14, fill: "#94a3b8" }}
              interval="preserveStartEnd"
            />
            <YAxis allowDecimals={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 11 }} label={{ value: "Count", angle: -90, position: "insideLeft", fill: "#94a3b8" }} />
            <Tooltip
              isAnimationActive={false}
              content={({ active, activeIndex }) => {
                const month = activeIndex == null ? undefined : chartData[Number(activeIndex)];
                return active && month ? <BookingCountsTooltip label={month.label} counts={month} /> : null;
              }}
            />
            <Area
              type="monotone"
              dataKey="room_nights"
              name="Room nights"
              stroke="#67c9e8"
              fill="#67c9e8"
              fillOpacity={0.2}
              dot={{ r: 3 }}
            />
            <Line
              type="monotone"
              dataKey="cancelled"
              name="Cancelled"
              stroke="#ff6269"
            />
            <Line
              type="monotone"
              dataKey="no_show"
              name="No show"
              stroke="#ffb84c"
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap justify-center gap-3 text-xs text-slate-600">
        {[
          { label: "Room nights", color: "#67c9e8" },
          { label: "Cancelled reservations", color: "#ff6269" },
          { label: "No-show reservations", color: "#ffb84c" }
        ].map((item) => <span key={item.label} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />{item.label}</span>)}
      </div>
      <p className="mt-3 text-xs text-slate-500">Room nights count rooms × nights stayed or booked. Cancellations and no-shows count reservations overlapping each month.</p>
    </div>
  );
}

export function RoomStatusChart({ data }: { data?: Array<{ status: string; count: number }> }) {
  if (!data) return <Empty label="Room status data is unavailable. Refresh after updating the server." compact />;
  const styles: Record<string, { label: string; color: string }> = {
    available: { label: "Available", color: "#51b18c" },
    occupied: { label: "Occupied", color: "#5ec4e0" },
    out_of_order: { label: "Out of order", color: "#ff6269" },
    maintenance: { label: "Maintenance", color: "#ffb84c" }
  };
  const total = data.reduce((sum, item) => sum + item.count, 0);
  if (!total) return <Empty label="No active rooms configured" compact />;
  const chartData = data.map((item) => ({ ...item, ...(styles[item.status] ?? { label: item.status, color: "#94a3b8" }) }));
  const slices = chartData.filter((item) => item.count > 0);
  return (
    <>
      <OverviewDonutLayout
        label="Total active rooms"
        total={total}
        chartClassName="xl:h-[230px]"
        details={
          <div className="grid gap-1.5 text-xs xl:gap-2 xl:text-sm">
            {chartData.map((item) => (
              <div key={item.status} className="flex items-center justify-between gap-1 xl:gap-2">
                <span className="inline-flex min-w-0 items-center gap-1.5 xl:gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="min-w-0 break-words">{item.label}</span>
                </span>
                <span className="shrink-0 text-slate-500 tabular-nums">
                  {item.count}<span className="sr-only xl:not-sr-only"> rooms</span> · {(item.count / total * 100).toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        }
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="count" nameKey="label" innerRadius="48%" outerRadius="68%" stroke="var(--theme-panel)" strokeWidth={2} label={({ percent }) => `${Math.round(Number(percent ?? 0) * 100)}%`}>
              {slices.map((item) => <Cell key={item.status} fill={item.color} />)}
            </Pie>
            <Tooltip
              isAnimationActive={false}
              content={({ active, activeIndex }) => {
                const status = activeIndex == null ? undefined : slices[Number(activeIndex)];
                return active && status
                  ? <PieSliceTooltip label={status.label} color={status.color} value={status.count} total={total} detail={`${status.count.toLocaleString()} ${status.count === 1 ? "room" : "rooms"}`} />
                  : null;
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </OverviewDonutLayout>
      <p className="mt-3 text-xs text-slate-500">Current room records. Available rooms may still need housekeeping.</p>
    </>
  );
}

export function RoomNightsByCountryMap({ data }: { data: RoomNightGroup[] }) {
  const maximum = Math.max(...data.map((item) => item.room_nights), 1);

  if (!data.length) {
    return <Empty label="No guest-country room nights for this period" />;
  }

  return (
    <div className="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3">
      {data.map((item) => (
        <div
          key={item.label}
          className="rounded-lg border border-line bg-slate-50 p-4"
        >
          <div className="flex justify-between gap-3">
            <b>{item.label}</b>
            <span>{item.room_nights} nights</span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-cyan-500"
              style={{ width: `${(item.room_nights / maximum) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function OverviewDonutLayout({ label, total, totalClassName = "", chartClassName, details, children }: {
  label: string;
  total: number;
  totalClassName?: string;
  chartClassName: string;
  details: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-x-3 xl:flex xl:min-h-[310px] xl:flex-col xl:items-stretch">
      <div className={"aspect-square w-full min-w-0 max-w-44 justify-self-center max-xl:[&_.recharts-pie-label-text]:hidden max-xl:[&_.recharts-pie-label-line]:hidden xl:order-2 xl:aspect-auto xl:max-w-none " + chartClassName}>
        {children}
      </div>
      <div className="min-w-0 max-xl:space-y-2 xl:contents">
        <div className="xl:order-1 xl:text-center">
          <p className="text-xs text-slate-500 xl:text-sm">{label}</p>
          <p className={"break-words text-2xl font-semibold xl:text-3xl " + totalClassName}>{total}</p>
        </div>
        <div className="xl:order-3">{details}</div>
      </div>
    </div>
  );
}

function Legend({ data }: { data: Array<RoomNightGroup & { color: string; value: number }> }) {
  return (
    <div className="flex flex-col gap-1.5 text-xs xl:flex-row xl:flex-wrap xl:justify-center xl:gap-4 xl:text-sm">
      {data.map((item) => (
        <span
          key={item.label}
          className="inline-flex min-w-0 items-center gap-1.5 text-slate-600"
        >
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full xl:h-3 xl:w-3"
            style={{ backgroundColor: item.color }}
          />
          <span className="min-w-0 break-words">{item.label} ({Math.round(item.value)}%)</span>
        </span>
      ))}
    </div>
  );
}

function Empty({ label, compact = false }: { label: string; compact?: boolean }) {
  return (
    <div className={"grid place-items-center text-center text-slate-500 " + (compact ? "min-h-[96px] xl:min-h-[310px]" : "min-h-[310px]")}>
      {label}
    </div>
  );
}

function formatMonth(value: string) {
  return new Intl.DateTimeFormat("en-LK", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC"
  }).format(new Date(`${value}-01T00:00:00Z`));
}
