"use client";

import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BedDouble, CalendarDays, Users, X } from "lucide-react";
import type { DashboardDateRange, DashboardSummary } from "@/app/lib/dashboard-api";
import { DashboardMetricCard, DateRangePill } from "../components/dashboard-controls";
import { MetricProgress } from "../components/dashboard-metric-details";
import { DashboardPanel } from "../components/dashboard-panel";
import { BookingCountsTooltip } from "../components/booking-counts-tooltip";
import { PieChartLayout } from "../components/pie-chart-layout";
import { PieSliceTooltip } from "../components/pie-slice-tooltip";

type TravelAgents = DashboardSummary["travel_agents"];

const bookingStatusColors = {
  room_nights: "var(--property-accent)",
  cancelled: "var(--reservation-cancelled)",
  no_show: "var(--reservation-no-show)"
};

export function DashboardTravelAgents({ data, period, onApplyPeriod }: {
  data: TravelAgents;
  period: DashboardDateRange;
  onApplyPeriod: (period: DashboardDateRange) => Promise<void>;
}) {
  const { room_nights: nights, cancelled, no_show: noShows, new_bookings: bookings } = data.summary;
  const agentsWithRoomNights = data.agents.filter((agent) => agent.room_nights > 0).length;
  const periodLabel = `${formatDate(period.date_from)} - ${formatDate(period.date_to)}`;
  const calendar = (label: string) => <DateRangePill
    label={periodLabel}
    value={period}
    onApply={onApplyPeriod}
    ariaLabel={label}
    align="left"
    anchorToPanel
  />;
  return <div className="pms-metric-section">
    <div className="relative flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">Travel Agent Reservation Summary</h2><p className="mt-1 text-sm text-slate-500">Room nights, cancellations, no-shows and bookings. Date selection applies to all charts.</p></div>{calendar("Select Travel Agent Summary dates")}</div>
    <dl aria-label="Travel agent summary" className="grid pms-metric-row grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
      <DashboardMetricCard title="Room Nights" value={nights} icon={<BedDouble />}>
        {nights > 0 ? agentCountLabel(agentsWithRoomNights) : "No booked room nights"}
      </DashboardMetricCard>
      <DashboardMetricCard title="Cancelled" value={cancelled} icon={<X />}>
        <BookingShare count={cancelled} total={bookings} />
      </DashboardMetricCard>
      <DashboardMetricCard title="No Show" value={noShows} icon={<Users />}>
        <BookingShare count={noShows} total={bookings} />
      </DashboardMetricCard>
      <DashboardMetricCard title="New Bookings" value={bookings} icon={<CalendarDays />}>
        {bookings > 0 ? agentCountLabel(data.agents.length) : "No agent bookings in range"}
      </DashboardMetricCard>
    </dl>
    <div className="grid pms-card-grid xl:grid-cols-2">
      <DashboardPanel
        title="Agent Booking Status"
        subtitle="Room nights, cancellations and no-shows by agent"
        className="min-w-0"
        headerClassName="relative"
        action={calendar("Select Agent Booking Status dates")}
      >
        <AgentBars data={data.agents} />
      </DashboardPanel>
      <DashboardPanel
        title="Room Night Distribution"
        subtitle="Room-night share by agent"
        className="min-w-0"
        headerClassName="relative"
        bodyClassName="max-xl:!p-3"
        action={calendar("Select Room Night Distribution dates")}
      >
        <Distribution period={periodLabel} data={data.agents.map((item) => ({ label: item.label, value: item.room_nights }))} />
      </DashboardPanel>
      <DashboardPanel
        title="Meal Plan Distribution"
        subtitle="Room nights by meal plan"
        className="min-w-0"
        headerClassName="relative"
        bodyClassName="max-xl:!p-3"
        action={calendar("Select Meal Plan Distribution dates")}
      >
        <Distribution period={periodLabel} data={data.meal_plans.map((item) => ({ label: item.label, value: item.room_nights }))} />
      </DashboardPanel>
    </div>
  </div>;
}

function BookingShare({ count, total }: { count: number; total: number }) {
  if (!total) return "No agent bookings in range";
  return (
    <>
      <MetricProgress value={count} total={total} />
      {count.toLocaleString()} of {total.toLocaleString()} agent bookings
    </>
  );
}

function agentCountLabel(count: number) {
  return "Across " + count.toLocaleString() + (count === 1 ? " agent" : " agents");
}

function AgentBars({ data }: { data: TravelAgents["agents"] }) {
  if (!data.length) return <Empty label="No travel-agent reservations for this period" />;
  return (
    <div className="h-[380px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 14, right: 28, left: 12, bottom: 45 }}>
          <CartesianGrid stroke="#e8edf4" strokeDasharray="4 4" />
          <XAxis dataKey="label" angle={-30} textAnchor="end" />
          <YAxis allowDecimals={false} label={{ value: "Count", angle: -90, position: "insideLeft", fill: "#94a3b8" }} />
          <Legend
            verticalAlign="top"
            wrapperStyle={{ paddingBottom: 8 }}
            content={({ payload }) => (
              <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-sm">
                {payload?.map((entry) => (
                  <li key={entry.value} className="inline-flex items-center gap-1.5" style={{ color: entry.color }}>
                    <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-current" />
                    {entry.value}
                  </li>
                ))}
              </ul>
            )}
          />
          <Tooltip
            cursor={{ fill: bookingStatusColors.room_nights, fillOpacity: 0.1 }}
            isAnimationActive={false}
            content={({ active, activeIndex }) => {
              const agent = activeIndex == null ? undefined : data[Number(activeIndex)];
              return active && agent
                ? <BookingCountsTooltip label={agent.label} counts={agent} colors={bookingStatusColors} />
                : null;
            }}
          />
          <Bar dataKey="room_nights" name="Room Nights" fill={bookingStatusColors.room_nights} radius={[3, 3, 0, 0]} />
          <Bar dataKey="cancelled" name="Cancelled" fill={bookingStatusColors.cancelled} />
          <Bar dataKey="no_show" name="No Show" fill={bookingStatusColors.no_show} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Distribution({ data, period }: { data: Array<{ label: string; value: number }>; period: string }) {
  const colors = ["#5ec4e0", "#ff6269", "#8980df", "#ffb84c", "#7acb93"];
  const visible = data.filter((item) => item.value > 0)
    .map((item, index) => ({ ...item, color: colors[index % colors.length] }));
  const total = visible.reduce((sum, item) => sum + item.value, 0);
  if (!visible.length) return <Empty label="No room-night distribution for this period" compact />;

  const legend = (
    <ul className="grid gap-1.5 text-xs xl:gap-2 xl:px-3">
      {visible.map((item) => (
        <li key={item.label} className="flex items-center justify-between gap-1 xl:gap-3">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
            <span className="min-w-0 break-words">{item.label}</span>
          </span>
          <span className="shrink-0 tabular-nums">{(item.value / total * 100).toFixed(1)}%</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="xl:min-h-[380px]">
      <PieChartLayout
        summary={{ label: "Total Room Nights", total: total.toLocaleString(), totalClassName: "text-purple-500" }}
        details={legend}
        chartClassName="xl:h-[280px] xl:flex-1 xl:basis-80"
        className=""
        desktopLegendBesideChart
      >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={visible}
                dataKey="value"
                nameKey="label"
                cx="50%"
                cy="50%"
                innerRadius="40%"
                outerRadius="60%"
                stroke="var(--theme-panel)"
                label={({ name, percent }) => `${String(name).length > 16 ? `${String(name).slice(0, 14)}…` : name} (${Math.round(Number(percent ?? 0) * 100)}%)`}
                fontSize={11}
              >
                {visible.map((item) => <Cell key={item.label} fill={item.color} />)}
              </Pie>
              <Tooltip
                isAnimationActive={false}
                content={({ active, activeIndex }) => {
                  const slice = activeIndex == null ? undefined : visible[Number(activeIndex)];
                  if (!active || !slice) return null;

                  return (
                    <PieSliceTooltip
                      label={slice.label}
                      color={slice.color}
                      value={slice.value}
                      total={total}
                      detail={`${slice.value.toLocaleString()} room ${slice.value === 1 ? "night" : "nights"}`}
                    />
                  );
                }}
              />
            </PieChart>
          </ResponsiveContainer>
      </PieChartLayout>
      <p className="mt-3 hidden text-center text-xs text-slate-500 xl:block">Showing data for {period}</p>
    </div>
  );
}

function Empty({ label, compact = false }: { label: string; compact?: boolean }) {
  return (
    <div className={`grid place-items-center text-center text-slate-500 ${compact ? "min-h-24 xl:min-h-[380px]" : "min-h-[380px]"}`}>
      {label}
    </div>
  );
}
function formatDate(value: string) { return new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)); }
