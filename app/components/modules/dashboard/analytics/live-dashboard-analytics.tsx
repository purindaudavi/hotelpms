"use client";

import { useState } from "react";
import { Banknote, BedDouble, CalendarRange, Clock } from "lucide-react";
import { Area, Bar, ComposedChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DashboardMetricCard, SegmentedControl } from "../components/dashboard-controls";
import type { DashboardSummary } from "@/app/lib/dashboard-api";
import { AnalyticsCard } from "../components/dashboard-panel";
import { PieSliceTooltip } from "../components/pie-slice-tooltip";

const colors = ["#10b981", "#6366f1", "#f43f5e", "#f59e0b", "#06b6d4", "#64748b"];

export function DashboardAnalytics({ data }: { data: DashboardSummary }) {
  const { analytics, currency } = data;
  const [revenueView, setRevenueView] = useState("Area");
  const occupancyColor = "#6366f1";
  const revenueColor = revenueView === "Bar" ? "#10b981" : "#6366f1";
  const performance = analytics.monthly_performance.map((item) => ({ ...item, label: formatMonth(item.month) }));
  const latest = performance.at(-1);
  const arrivalMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(data.as_of)).toUpperCase();
  const stayMetrics = analytics.stay_metrics;
  return <div className="space-y-4">
    <dl aria-label="Analytics summary" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <DashboardMetricCard title="Average stay length" value={formatBookingDuration(stayMetrics?.average_stay_nights, "night")} icon={<CalendarRange />}>
        Nights per stay · {arrivalMonth}
      </DashboardMetricCard>
      <DashboardMetricCard title="Average booking lead time" value={formatBookingDuration(stayMetrics?.average_lead_days, "day")} icon={<Clock />}>
        Days before check-in · {arrivalMonth}
      </DashboardMetricCard>
      <DashboardMetricCard title="ADR" value={money(latest?.adr ?? 0, currency)} icon={<BedDouble />}>
        Average daily rate
      </DashboardMetricCard>
      <DashboardMetricCard title="RevPAR" value={money(latest?.revpar ?? 0, currency)} icon={<Banknote />}>
        Revenue per available room night
      </DashboardMetricCard>
    </dl>
    <div className="grid gap-4 xl:grid-cols-2">
      <AnalyticsCard
        title="Reservation Revenue"
        subtitle="Monthly reservation totals"
        action={<SegmentedControl options={["Area", "Bar"]} value={revenueView} onChange={setRevenueView} />}
      >
        <div className="h-[330px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={performance} margin={{ top: 16, right: 24, left: 22, bottom: 8 }}>
              <CartesianGrid stroke="#d4d4d8" strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="label" tickLine={false} />
              <YAxis tickLine={false} tickFormatter={(value) => Number(value).toLocaleString()} />
              <Tooltip
                isAnimationActive={false}
                content={({ active, activeIndex }) => {
                  const month = activeIndex == null ? undefined : performance[Number(activeIndex)];
                  if (!active || !month) return null;

                  return <MonthlyMetricTooltip month={month.label} value={money(month.revenue, currency)} metric="Revenue" color={revenueColor} />;
                }}
              />
              {revenueView === "Bar"
                ? <Bar dataKey="revenue" name="Revenue" fill={revenueColor} radius={[4, 4, 0, 0]} />
                : <Area type="monotone" dataKey="revenue" name="Revenue" stroke={revenueColor} fill={revenueColor} fillOpacity={0.2} strokeWidth={2} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </AnalyticsCard>
      <AnalyticsCard title="Revenue Breakdown" subtitle="Saved reservation financial components"><MetricPie data={analytics.revenue_breakdown.map((item) => ({ label: readable(item.label), value: item.value }))} currency={currency} /></AnalyticsCard>
      <AnalyticsCard title="Booking Segments" subtitle="Current-month reservation mix"><MetricPie data={analytics.guest_demographics} /></AnalyticsCard>
      <AnalyticsCard title="Occupancy Performance" subtitle="Monthly occupied-room-night percentage">
        <div className="h-[330px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={performance} margin={{ top: 16, right: 24, left: 10, bottom: 8 }}>
              <CartesianGrid stroke="#d4d4d8" strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="label" tickLine={false} />
              <YAxis domain={[0, 100]} tickFormatter={(value) => `${value}%`} />
              <Tooltip
                isAnimationActive={false}
                content={({ active, activeIndex }) => {
                  const month = activeIndex == null ? undefined : performance[Number(activeIndex)];
                  if (!active || !month) return null;

                  return <MonthlyMetricTooltip month={month.label} value={`${month.occupancy.toFixed(1)}%`} metric="Occupancy" color={occupancyColor} />;
                }}
              />
              <Line type="monotone" dataKey="occupancy" name="Occupancy" stroke={occupancyColor} strokeWidth={3} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </AnalyticsCard>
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
  if (!visible.length) return <div className="grid min-h-[330px] place-items-center text-slate-500">No saved data for this period</div>;
  return <div className="min-h-[330px]">
    <div className="h-[280px]"><ResponsiveContainer width="100%" height="100%"><PieChart>
      <Pie data={visible} dataKey="value" nameKey="label" cx="50%" cy="50%" outerRadius="58%" stroke="var(--theme-panel)" strokeWidth={1} label={({ percent }) => `${Math.round(Number(percent ?? 0) * 100)}%`} labelLine={false}>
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
    </PieChart></ResponsiveContainer></div>
    <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
      {visible.map((item) => <span key={item.label} className="inline-flex items-center gap-1.5" style={{ color: item.color }}><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />{item.label} {Math.round(item.value / total * 100)}%</span>)}
    </div>
  </div>;
}

function formatBookingDuration(value: number | null | undefined, unit: "night" | "day") {
  if (value == null) return "—";
  return value.toLocaleString("en-LK", { maximumFractionDigits: 2 }) + " " + (value === 1 ? unit : unit + "s");
}

function money(value: number, currency: string) { return `${currency} ${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`; }
function formatMonth(value: string) { return new Intl.DateTimeFormat("en-LK", { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${value}-01T00:00:00Z`)); }
function readable(value: string) { return value.split("_").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" "); }
