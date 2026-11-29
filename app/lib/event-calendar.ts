import type { EventBooking } from "@/app/components/modules/reservation/types";

export function addEventDays(value: string, days: number) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function eventWeekStart(value: string) {
  return addEventDays(value, -new Date(`${value}T00:00:00.000Z`).getUTCDay());
}

export function eventToday(timezone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: string) => parts.find(item => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function eventTime(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

export function eventBounds(event: EventBooking) {
  return { start: Date.parse(`${event.date}T${event.start}:00.000Z`), end: Date.parse(`${event.endDate || event.date}T${event.end}:00.000Z`) };
}

export type EventSegment = { key: string; day: string; start: number; end: number; event: EventBooking };
export type EventLayout = { laneIndex: number; laneCount: number };

export function eventSegments(events: EventBooking[], days: string[]) {
  return days.flatMap(day => {
    const midnight = Date.parse(`${day}T00:00:00.000Z`);
    return events.flatMap(event => {
      const bounds = eventBounds(event);
      const start = Math.max(0, (bounds.start - midnight) / 60000);
      const end = Math.min(1440, (bounds.end - midnight) / 60000);
      return start < end ? [{ key: `${event.id}:${day}`, day, start, end, event }] : [];
    });
  });
}

export function createEventLayouts(segments: EventSegment[]) {
  const layouts = new Map<string, EventLayout>();
  const days = new Set(segments.map(segment => segment.day));
  for (const day of days) {
    const sorted = segments.filter(segment => segment.day === day).sort((a, b) => a.start - b.start || a.end - b.end);
    let group: EventSegment[] = [], groupEnd = -1;
    function place() {
      const lanes: number[] = [];
      const assigned = group.map(segment => {
        let index = lanes.findIndex(end => end <= segment.start);
        if (index < 0) index = lanes.length;
        lanes[index] = segment.end;
        return { segment, index };
      });
      assigned.forEach(({ segment, index }) => layouts.set(segment.key, { laneIndex: index, laneCount: lanes.length }));
    }
    for (const segment of sorted) {
      if (group.length && segment.start >= groupEnd) { place(); group = []; groupEnd = -1; }
      group.push(segment); groupEnd = Math.max(groupEnd, segment.end);
    }
    place();
  }
  return layouts;
}
