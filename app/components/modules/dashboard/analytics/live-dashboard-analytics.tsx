"use client";

import { useState, type CSSProperties } from "react";
import { Banknote, BedDouble, CalendarRange, Clock } from "lucide-react";
import { Area, Bar, ComposedChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DashboardMetricCard, SegmentedControl } from "../components/dashboard-controls";
import { MetricMoney } from "../components/dashboard-metric-details";
import type { DashboardSummary } from "@/app/lib/dashboard-api";
import { DashboardPanel } from "../components/dashboard-panel";
import { PieChartLayout } from "../components/pie-chart-layout";
import { PieSliceTooltip } from "../components/pie-slice-tooltip";

const colors = ["#10b981", "#6366f1", "#f43f5e", "#f59e0b", "#06b6d4", "#64748b"];
const compactAmount = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const compactMonthlyChart = {
  widthThreshold: 420,
  margin: { top: 12, right: 14, left: 0, bottom: 4 },
  axisWidth: 36,
  tick: { fontSize: 11 },
  monthLabel: (label: string) => label.split(" ")[0]
};
const wideMonthlyChart = {
  margin: { top: 14, right: 20, left: 2, bottom: 6 },
  axisWidth: 44,
  tick: { fontSize: 12, fill: "#64748b" },
  line: "rgb(var(--theme-line-rgb))",
  tickMargin: 6
};

export function DashboardAnalytics({ data }: { data: DashboardSummary }) {
  const { analytics, currency } = data;
  const [revenueView, setRevenueView] = useState("Area");
  const [compactRevenue, setCompactRevenue] = useState(false);
  const [compactOccupancy, setCompactOccupancy] = useState(false);
  const occupancyColor = "#6366f1";
  const revenueColor = revenueView === "Bar" ? "#10b981" : "#6366f1";
  const performance = analytics.monthly_performance.map((item) => ({ ...item, label: formatMonth(item.month) }));
  const latest = performance.at(-1);
  const arrivalMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(data.as_of)).toUpperCase();
  const stayMetrics = analytics.stay_metrics;
  return <div className="pms-metric-section">
    <dl aria-label="Analytics summary" className="grid pms-metric-row grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
      <DashboardMetricCard title="Average stay length" value={formatBookingDuration(stayMetrics?.average_stay_nights, "night")} icon={<CalendarRange />}>
        Nights per stay · {arrivalMonth}
      </DashboardMetricCard>
      <DashboardMetricCard title="Average booking lead time" value={formatBookingDuration(stayMetrics?.average_lead_days, "day")} icon={<Clock />}>
        Days before check-in · {arrivalMonth}
      </DashboardMetricCard>
      <DashboardMetricCard title="ADR" value={<MetricMoney currency={currency} amount={formatAmount(latest?.adr ?? 0)} />} icon={<BedDouble />}>
        Average daily rate
      </DashboardMetricCard>
      <DashboardMetricCard title="RevPAR" value={<MetricMoney currency={currency} amount={formatAmount(latest?.revpar ?? 0)} />} icon={<Banknote />}>
        Revenue per available room night
      </DashboardMetricCard>
    </dl>
    <div className="grid pms-card-grid xl:grid-cols-2">
      <DashboardPanel
        title="Reservation Revenue"
        subtitle="Monthly reservation totals"
        className="min-w-0"
        bodyClassName="max-sm:!p-3"
        action={<SegmentedControl options={["Area", "Bar"]} value={revenueView} onChange={setRevenueView} />}
      >
        <div className="h-[250px] sm:h-[330px]">
          <ResponsiveContainer width="100%" height="100%" onResize={(width) => setCompactRevenue(width < compactMonthlyChart.widthThreshold)}>
            <ComposedChart data={performance} margin={compactRevenue ? compactMonthlyChart.margin : wideMonthlyChart.margin}>
              <CartesianGrid stroke={compactRevenue ? "#d4d4d8" : wideMonthlyChart.line} strokeDasharray="4 4" vertical={false} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={compactRevenue ? undefined : { stroke: wideMonthlyChart.line }}
                tick={compactRevenue ? compactMonthlyChart.tick : wideMonthlyChart.tick}
                tickMargin={compactRevenue ? undefined : wideMonthlyChart.tickMargin}
                tickFormatter={compactRevenue ? compactMonthlyChart.monthLabel : undefined}
              />
              <YAxis
                width={compactRevenue ? compactMonthlyChart.axisWidth : wideMonthlyChart.axisWidth}
                tickLine={false}
                axisLine={compactRevenue ? undefined : false}
                tick={compactRevenue ? compactMonthlyChart.tick : wideMonthlyChart.tick}
                tickMargin={compactRevenue ? undefined : wideMonthlyChart.tickMargin}
                tickFormatter={(value) => compactAmount.format(value)}
              />
              <Tooltip
                isAnimationActive={false}
                content={({ active, activeIndex }) => {
                  const month = activeIndex == null ? undefined : performance[Number(activeIndex)];
                  if (!active || !month) return null;

                  return <MonthlyMetricTooltip month={month.label} value={money(month.revenue, currency)} metric="Revenue" color={revenueColor} />;
                }}
              />
              {revenueView === "Bar"
                ? <Bar dataKey="revenue" name="Revenue" fill={revenueColor} maxBarSize={compactRevenue ? 22 : 40} radius={[4, 4, 0, 0]} />
                : <Area type="monotone" dataKey="revenue" name="Revenue" stroke={revenueColor} fill={revenueColor} fillOpacity={0.2} strokeWidth={2} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </DashboardPanel>
      <DashboardPanel
        title="Revenue Breakdown"
        subtitle="Saved reservation financial components"
        className="min-w-0"
        bodyClassName="max-sm:!p-3"
      >
        <MetricPie data={analytics.revenue_breakdown.map((item) => ({ label: readable(item.label), value: item.value }))} currency={currency} />
      </DashboardPanel>
      <DashboardPanel
        title="Booking Segments"
        subtitle="Current-month reservation mix"
        className="min-w-0"
        bodyClassName="max-sm:!p-3"
      >
        <MetricPie data={analytics.guest_demographics} />
      </DashboardPanel>
      <DashboardPanel
        title="Occupancy Performance"
        subtitle="Monthly occupied-room-night percentage"
        className="min-w-0"
        bodyClassName="max-sm:!p-3"
      >
        <div className="h-[250px] sm:h-[330px]">
          <ResponsiveContainer width="100%" height="100%" onResize={(width) => setCompactOccupancy(width < compactMonthlyChart.widthThreshold)}>
            <LineChart data={performance} margin={compactOccupancy ? compactMonthlyChart.margin : wideMonthlyChart.margin}>
              <CartesianGrid stroke={compactOccupancy ? "#d4d4d8" : wideMonthlyChart.line} strokeDasharray="4 4" vertical={false} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={compactOccupancy ? undefined : { stroke: wideMonthlyChart.line }}
                tick={compactOccupancy ? compactMonthlyChart.tick : wideMonthlyChart.tick}
                tickMargin={compactOccupancy ? undefined : wideMonthlyChart.tickMargin}
                tickFormatter={compactOccupancy ? compactMonthlyChart.monthLabel : undefined}
              />
              <YAxis
                domain={[0, 100]}
                width={compactOccupancy ? compactMonthlyChart.axisWidth : wideMonthlyChart.axisWidth}
                tickLine={false}
                axisLine={compactOccupancy ? undefined : false}
                tick={compactOccupancy ? compactMonthlyChart.tick : wideMonthlyChart.tick}
                tickMargin={compactOccupancy ? undefined : wideMonthlyChart.tickMargin}
                tickFormatter={(value) => `${value}%`}
              />
              <Tooltip
                isAnimationActive={false}
                content={({ active, activeIndex }) => {
                  const month = activeIndex == null ? undefined : performance[Number(activeIndex)];
                  if (!active || !month) return null;

                  return <MonthlyMetricTooltip month={month.label} value={`${month.occupancy.toFixed(1)}%`} metric="Occupancy" color={occupancyColor} />;
                }}
              />
              <Line
                type="monotone"
                dataKey="occupancy"
                name="Occupancy"
                stroke={occupancyColor}
                strokeWidth={compactOccupancy ? 2 : 2.5}
                dot={compactOccupancy ? { r: 2.5 } : undefined}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </DashboardPanel>
    </div>
    <p className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">Dashboard Analytics shows operational booking performance. For complete income, expenses, and net profit or loss, open Financials → Profit &amp; Loss.</p>
  </div>;
}

function MonthlyMetricTooltip({ month, value, metric, color }: {
  month: string;
  value: string;
  metric: string;
  color: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-white px-4 py-3 text-sm text-slate-600 shadow-lg" role="status">
      <p className="font-medium">{month}</p>
      <p className="my-0.5 text-2xl font-semibold tabular-nums text-ink">{value}</p>
      <p className="flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
        {metric}
      </p>
    </div>
  );
}

function MetricPie({ data, currency }: { data: Array<{ label: string; value: number }>; currency?: string }) {
  const visible = data.map((item, index) => ({ ...item, color: colors[index % colors.length] })).filter((item) => item.value > 0);
  const total = visible.reduce((sum, item) => sum + item.value, 0);
  if (!visible.length) return <div className="grid min-h-24 place-items-center text-center text-slate-500 xl:min-h-[330px]">No saved data for this period</div>;
  const legend = (
    <ul className="flex flex-col gap-1.5 text-xs xl:flex-row xl:flex-wrap xl:justify-center xl:gap-x-4 xl:gap-y-2 xl:text-sm">
      {visible.map((item) => (
        <li
          key={item.label}
          className="flex min-w-0 items-center gap-1.5 text-slate-600 xl:text-[var(--slice-color)]"
          style={{ "--slice-color": item.color } as CSSProperties}
        >
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--slice-color)]" />
          <span className="min-w-0 flex-1 break-words">{item.label}</span>
          <span className="shrink-0 tabular-nums">{Math.round(item.value / total * 100)}%</span>
        </li>
      ))}
    </ul>
  );
  return <PieChartLayout chartClassName="xl:h-[280px]" className="xl:min-h-[330px]" details={legend}>
    <ResponsiveContainer width="100%" height="100%"><PieChart>
      <Pie
        data={visible}
        dataKey="value"
        nameKey="label"
        innerRadius="48%"
        outerRadius="68%"
        paddingAngle={visible.length > 1 ? 2 : 0}
        stroke="var(--theme-panel)"
        strokeWidth={2}
        label={({ percent }) => `${Math.round(Number(percent ?? 0) * 100)}%`}
        labelLine={false}
      >
        {visible.map((item) => <Cell key={item.label} fill={item.color} />)}
      </Pie>
      <Tooltip
        isAnimationActive={false}
        content={({ active, activeIndex }) => {
          const slice = activeIndex == null ? undefined : visible[Number(activeIndex)];
          if (!active || !slice) return null;

          const detail = currency
            ? money(slice.value, currency)
            : `${slice.value.toLocaleString()} ${slice.value === 1 ? "reservation" : "reservations"}`;
          return <PieSliceTooltip label={slice.label} color={slice.color} value={slice.value} total={total} detail={detail} />;
        }}
      />
    </PieChart></ResponsiveContainer>
  </PieChartLayout>;
}

function formatBookingDuration(value: number | null | undefined, unit: "night" | "day") {
  if (value == null) return "—";
  return value.toLocaleString("en-LK", { maximumFractionDigits: 2 }) + " " + (value === 1 ? unit : unit + "s");
}

function formatAmount(value: number) { return value.toLocaleString("en-US", { maximumFractionDigits: 2 }); }
function money(value: number, currency: string) { return `${currency} ${formatAmount(value)}`; }
function formatMonth(value: string) { return new Intl.DateTimeFormat("en-LK", { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${value}-01T00:00:00Z`)); }
function readable(value: string) { return value.split("_").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" "); }
