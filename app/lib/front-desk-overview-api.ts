import { api } from "./api";
import type { RoomIndicatorStatus } from "@/app/components/modules/settings/property/property-types";

export type RoomNow = { id: string; code: string; status: RoomIndicatorStatus };

export type FrontDeskOverview = {
  property_id: string; as_of: string; timezone: string; generated_at: string;
  rooms_now: RoomNow[];
  arrivals: { total: number; completed: number; guests: number };
  checkouts: { total: number; completed: number; deadline: string | null; unpaid_bills: number };
  in_house: { rooms: number; total: number; guests: number };
  rooms_ready: { ready: number; total: number; dirty: number; out_of_order: number; cleaning: number; maintenance: number };
};

export async function getFrontDeskOverview(propertyId: string, signal?: AbortSignal) {
  const response = await api.get<{ overview: FrontDeskOverview }>("/bookings/front-desk-overview", { params: { property_id: propertyId }, signal });
  return response.data.overview;
}
