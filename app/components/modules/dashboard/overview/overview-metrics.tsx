import { BarChart3, LogIn, LogOut } from "lucide-react";
import type { DashboardSummary } from "@/app/lib/dashboard-api";
import { DashboardMetricCard } from "../components/dashboard-controls";
import { formatMetricPercent, MetricProgress, RevenueMetricCard } from "../components/dashboard-metric-details";

const segmentedRoomLimit = 8;

export function OverviewMetrics({ overview, currency }: Pick<DashboardSummary, "overview" | "currency">) {
  const {
    arrivals, arrival_guests: guests,
    departure_rooms: departures, checked_out_departure_rooms: completed, checkout_deadline: deadline,
    occupied_rooms: occupied, sellable_rooms: sellable, occupancy, revenue_to_date: revenue
  } = overview;
  const checkoutDetail = !departures ? "No checkouts scheduled"
    : completed == null ? "" : completed + " of " + departures + " checked out";
  const checkoutCaption = [checkoutDetail, deadline && "by " + deadline].filter(Boolean).join(" \u00b7 ");
  const roomDetail = sellable ? occupied + " of " + sellable + "  rooms occupied " : "No rooms sellable";

  return (
    <dl aria-label="Property overview" className="grid pms-metric-row grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
      <DashboardMetricCard
        title="Arrivals"
        value={arrivals ? arrivals : <span className="text-ink/50">0</span>}
        icon={<LogIn />}
      >
        {arrivals ? guests + (guests === 1 ? " guest" : " guests") : "No check-ins today"}
      </DashboardMetricCard>
      <DashboardMetricCard
        title="Checkouts today"
        value={<>{departures} <span className="whitespace-nowrap text-xs font-normal tracking-normal text-slate-500">{departures === 1 ? "room today" : "rooms today"}</span></>}
        icon={<LogOut />}
      >
        {departures > 0 && completed != null && <MetricProgress value={completed} total={departures} />}
        {checkoutCaption}
      </DashboardMetricCard>
      <DashboardMetricCard title="Occupancy" value={formatMetricPercent(occupancy)} icon={<BarChart3 />}>
        {sellable > 0 && (
          sellable <= segmentedRoomLimit ? (
            <div aria-hidden="true" className="mb-1.5 flex gap-1">
              {Array.from({ length: sellable }, (_, room) => (
                <span key={room} className={"h-1.5 flex-1 rounded-full " + (room < occupied ? "property-accent-bg" : "bg-slate-100")} />
              ))}
            </div>
          ) : <MetricProgress value={occupied} total={sellable} />
        )}
        {roomDetail}
      </DashboardMetricCard>
      <RevenueMetricCard
        title="Revenue"
        currency={currency}
        revenue={revenue}
        fallbackValue={overview.revenue}
        fallbackDetail={overview.revenue_label}
      />
    </dl>
  );
}
