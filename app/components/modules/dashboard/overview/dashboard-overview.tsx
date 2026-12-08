"use client";

import type { DashboardDateRange, DashboardSummary } from "@/app/lib/dashboard-api";
import type { DashboardRanges, LoadDashboardRange } from "../types";
import { DateRangePill } from "../components/dashboard-controls";
import { DashboardPanel } from "../components/dashboard-panel";
import { OccupancyAreaChart } from "./occupancy-area-chart";
import { OverviewMetrics } from "./overview-metrics";
import { Gauge, MonthlyRoomNightChart, PlatformBookingsDonut, RoomNightsByCountryMap, RoomStatusChart } from "./live-overview-charts";

export function DashboardOverview({
  data,
  ranges,
  loadRangeData
}: {
  data: DashboardSummary;
  ranges: DashboardRanges;
  loadRangeData: LoadDashboardRange;
}) {
  const trend = ranges.trend ?? data;
  const sources = ranges.bookingSources ?? data;
  const monthly = ranges.monthlyRoomNights ?? data;
  const countries = ranges.guestCountries ?? data;
  const trendPeriod = ranges.trend?.period ?? periodForTrend(data);
  const monthlyPeriod = ranges.monthlyRoomNights?.period ?? periodForMonths(data);

  return (
    <div className="pms-metric-section">
      <OverviewMetrics overview={data.overview} currency={data.currency} />

      <div className="pms-card-stack">
        <div className="grid pms-card-grid xl:grid-cols-3">
          <DashboardPanel
            className="flex min-w-0 flex-col xl:col-span-2 [&>div:first-child]:border-transparent"
            bodyClassName="flex flex-1 flex-col"
            title="Occupancy Trends"
            subtitle="Daily room demand for the selected date range"
            action={<DateRangePill label={formatPeriod(trendPeriod)} value={trendPeriod} onApply={(period) => loadRangeData("trend", period)} ariaLabel="Select Occupancy Trends date range" />}
          >
            <div className="relative min-h-72 flex-1">
              <div className="absolute inset-0">
                <OccupancyAreaChart data={trend.occupancy_trend} asOf={data.as_of} />
              </div>
            </div>
          </DashboardPanel>
          <DashboardPanel
            title="Monthly Occupancy"
            subtitle="Based on existing bookings for this month and next"
            bodyClassName="max-sm:!p-3"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-4 xl:grid-cols-1">
              {data.monthly_occupancy.map((item) => (
                <Gauge
                  key={item.month}
                  label={formatMonth(item.month)}
                  value={item.occupancy}
                  bookedRoomNights={item.occupied_room_nights}
                  totalRoomNights={item.available_room_nights}
                />
              ))}
            </div>
          </DashboardPanel>
        </div>

        <div className="grid pms-card-grid xl:grid-cols-3">
          <DashboardPanel title="Bookings by Source" subtitle="Room-night distribution by booking source" className="min-w-0" headerClassName="relative" bodyClassName="max-xl:!p-3" action={<DateRangePill anchorToPanel label={formatPeriod(sources.period)} value={sources.period} onApply={(period) => loadRangeData("bookingSources", period)} ariaLabel="Select Bookings by Source date range" align="left" />}>
            <PlatformBookingsDonut data={sources.booking_sources} />
          </DashboardPanel>
          <DashboardPanel title="Monthly Room Night Summary" subtitle="Room nights and reservation counts by stay month" className="min-w-0 max-xl:order-last" headerClassName="relative" action={<DateRangePill anchorToPanel monthOnly align="left" label={`${formatMonth(monthlyPeriod.date_from.slice(0, 7))} - ${formatMonth(monthlyPeriod.date_to.slice(0, 7))}`} value={monthlyPeriod} ariaLabel="Select summary month range" onApply={(period) => loadRangeData("monthlyRoomNights", period)} />}>
            <MonthlyRoomNightChart data={monthly.monthly_room_nights} />
          </DashboardPanel>
          <DashboardPanel title="Room Status Breakdown" subtitle="Current operational status of active rooms" className="min-w-0" bodyClassName="max-xl:!p-3">
            <RoomStatusChart data={data.room_statuses} />
          </DashboardPanel>
        </div>

        <DashboardPanel
          title="Room Nights by Country"
          subtitle="Geographic distribution - marker size and color intensity represent volume"
          action={<DateRangePill label={formatPeriod(countries.period)} value={countries.period} onApply={(period) => loadRangeData("guestCountries", period)} ariaLabel="Select Room Nights by Country date range" />}
        >
          <RoomNightsByCountryMap data={countries.countries} />
        </DashboardPanel>
      </div>
    </div>
  );
}

function periodForMonths(data: DashboardSummary): DashboardDateRange {
  const months = data.monthly_room_nights;
  if (!months.length) return data.period;
  const last = months[months.length - 1].month;
  return { date_from: `${months[0].month}-01`, date_to: new Date(Date.UTC(Number(last.slice(0, 4)), Number(last.slice(5, 7)), 0)).toISOString().slice(0, 10) };
}
function formatPeriod(period: DashboardDateRange) { return `${formatDate(period.date_from)} - ${formatDate(period.date_to)}`; }
function periodForTrend(data: DashboardSummary): DashboardDateRange {
  return data.occupancy_trend.length
    ? { date_from: data.occupancy_trend[0].date, date_to: data.occupancy_trend[data.occupancy_trend.length - 1].date }
    : data.period;
}
function formatDate(value: string) { return new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)); }
function formatMonth(value: string) { return new Intl.DateTimeFormat("en-LK", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}-01T00:00:00Z`)); }
