import type { EventBooking } from "@/app/components/modules/reservation/types";
import { api, getApiErrorMessage } from "./api";

type ApiEventStatus = "confirmed" | "tentative" | "blocked";
type ApiEvent = {
  _id: string; title: string; venue: string; event_date: string; end_date?: string;
  start_time: string; end_time: string; owner: string; status: ApiEventStatus;
  description?: string; version: number;
};
type EventListResponse = { count: number; total: number; page: number; pages: number; events: ApiEvent[] };
type EventResponse = { message: string; event: ApiEvent };
export type EventListOptions = { dateFrom: string; dateTo: string; venue?: string };
const statusFromApi: Record<ApiEventStatus, EventBooking["status"]> = { confirmed: "Confirmed", tentative: "Tentative", blocked: "Blocked" };
const statusToApi: Record<EventBooking["status"], ApiEventStatus> = { Confirmed: "confirmed", Tentative: "tentative", Blocked: "blocked" };

export async function listEventVenues(propertyId: string) {
  const response = await api.get<{ venues: string[]; timezone: string }>("/events/venues", { params: { property_id: propertyId } });
  return response.data;
}

export async function listEvents(propertyId: string, options: EventListOptions) {
  const events: EventBooking[] = [];
  let page = 1, pages = 1, total = 0;
  do {
    const response = await api.get<EventListResponse>("/events", {
      params: { property_id: propertyId, date_from: options.dateFrom, date_to: options.dateTo,
        venue: options.venue || undefined, page, limit: 200 }
    });
    events.push(...response.data.events.map(mapEvent));
    pages = response.data.pages; total = response.data.total; page++;
  } while (page <= pages);
  return { count: events.length, total, events };
}

export async function createEvent(propertyId: string, event: EventBooking) {
  const response = await api.post<EventResponse>("/events", eventPayload(propertyId, event));
  return mapEvent(response.data.event);
}
export async function updateEvent(propertyId: string, event: EventBooking) {
  const response = await api.patch<EventResponse>(`/events/${event.id}`, eventPayload(propertyId, event));
  return mapEvent(response.data.event);
}
export async function deleteEvent(propertyId: string, eventId: string, version: number) {
  await api.delete(`/events/${eventId}`, { params: { property_id: propertyId, version } });
}
export function getEventApiErrorMessage(error: unknown) {
  return getApiErrorMessage(error, "The event request could not be completed.");
}
function mapEvent(event: ApiEvent): EventBooking {
  return { id: event._id, title: event.title, venue: event.venue, date: event.event_date.slice(0, 10),
    endDate: (event.end_date || event.event_date).slice(0, 10), start: event.start_time, end: event.end_time,
    owner: event.owner, status: statusFromApi[event.status] ?? "Tentative", description: event.description || "", version: event.version ?? 0 };
}
function eventPayload(propertyId: string, event: EventBooking) {
  return { property_id: propertyId, title: event.title, venue: event.venue, event_date: event.date,
    end_date: event.endDate || event.date, start_time: event.start, end_time: event.end, owner: event.owner,
    status: statusToApi[event.status], description: event.description || "", version: event.version };
}
