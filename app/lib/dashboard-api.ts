import { api, getApiErrorMessage } from "./api";

export type DashboardSeriesPoint = {
  month: string;
  revenue: number;
  room_nights: number;
  occupancy: number;
  adr: number;
  revpar: number;
};

export type DailyOccupancy = {
  date: string;
  occupied_rooms: number;
  total_rooms: number;
  occupancy: number;
};

export type DashboardSummary = {
  property_id: string;
  as_of: string;
  period: { date_from: string; date_to: string };
  currency: string;
  generated_at: string;
  room_statuses?: Array<{ status: string; count: number }>;
  overview: {
    arrivals: number;
    arrival_guests: number;
    departures: number;
    departure_rooms: number;
    checked_out_departure_rooms?: number;
    checkout_deadline?: string | null;
    occupied_rooms: number;
    total_rooms: number;
    sellable_rooms: number;
    occupancy: number;
    revenue: number;
    revenue_label: string;
    revenue_to_date?: { current: number; previous: number; previous_month: string };
  };
  occupancy_trend: Array<DailyOccupancy & { previous?: DailyOccupancy }>;
  monthly_occupancy: Array<{ month: string; occupied_room_nights: number; available_room_nights: number; occupancy: number }>;
  booking_sources: Array<{ label: string; room_nights: number }>;
  monthly_room_nights: Array<{ month: string; room_nights: number; cancelled: number; no_show: number }>;
  countries: Array<{ label: string; room_nights: number }>;
  analytics: {
    stay_metrics?: { average_stay_nights: number | null; average_lead_days: number | null };
    monthly_performance: DashboardSeriesPoint[];
    revenue_breakdown: Array<{ label: string; value: number }>;
    guest_demographics: Array<{ label: string; value: number }>;
  };
  travel_agents: {
    summary: { room_nights: number; cancelled: number; no_show: number; new_bookings: number };
    agents: Array<{ label: string; room_nights: number; cancelled: number; no_show: number; new_bookings: number }>;
    meal_plans: Array<{ label: string; room_nights: number }>;
  };
};

type DashboardResponse = { dashboard: DashboardSummary };

export type DashboardDateRange = DashboardSummary["period"];

export async function getDashboardSummary(
  propertyId: string,
  asOf: string,
  currency: string,
  period?: DashboardDateRange,
  signal?: AbortSignal
) {
  const response = await api.get<DashboardResponse>("/reports/dashboard", {
    signal,
    params: {
      property_id: propertyId,
      as_of: asOf,
      currency,
      date_from: period?.date_from,
      date_to: period?.date_to
    }
  });
  return response.data.dashboard;
}

export function getDashboardApiErrorMessage(error: unknown) {
  return getApiErrorMessage(error, "Dashboard data could not be loaded from MongoDB.");
}
