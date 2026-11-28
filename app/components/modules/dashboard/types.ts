import type { DashboardDateRange, DashboardSummary } from "@/app/lib/dashboard-api";

export type DashboardProps = {
  propertyId: string;
  setToast: (message: string) => void;
};

export const dashboardTabs = ["Overview", "Analytics", "Travel Agents"] as const;

export type DashboardTab = (typeof dashboardTabs)[number];

export type DashboardRangeKey = "trend" | "bookingSources" | "monthlyRoomNights" | "guestCountries" | "travelAgents";
export type DashboardRanges = Partial<Record<DashboardRangeKey, DashboardSummary>>;
export type LoadDashboardRange = (chart: DashboardRangeKey, period: DashboardDateRange) => Promise<void>;
