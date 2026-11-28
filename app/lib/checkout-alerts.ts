import type { Reservation } from "@/app/data/pms-data";
import type { PropertyDetails } from "@/app/components/modules/settings/property/property-types";

type CheckoutSettings = Pick<PropertyDetails, "checkOutTimeFrom" | "checkOutTimeTo" | "timezone">;
export type CheckoutAlert = { title: string; message: string; deadline: string };
export type CheckoutAlerts = Record<string, CheckoutAlert>;

export function getCheckoutAlerts(reservations: Reservation[], settings: CheckoutSettings, now: number): CheckoutAlerts {
  const alerts: CheckoutAlerts = {};
  const { checkOutTimeFrom: from, checkOutTimeTo: to, timezone } = settings;
  if (!Number.isFinite(now) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(from) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(to)) return alerts;

  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
    });
  } catch {
    return alerts;
  }
  const deadlines = new Map<string, number>();
  for (const booking of reservations) {
    if (booking.status !== "Checked-in") continue;
    let deadline = deadlines.get(booking.checkOut);
    if (deadline === undefined) {
      deadline = checkoutDeadline(booking.checkOut, from, to, formatter);
      deadlines.set(booking.checkOut, deadline);
    }
    const remaining = deadline - now;
    if (!Number.isFinite(remaining) || remaining > 2 * 60 * 60 * 1000) continue;

    const formatted = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone, day: "numeric", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: true
    }).format(deadline);
    const due = formatted + " (" + timezone + ")";
    const minutes = Math.max(0, Math.ceil(remaining / 60_000));
    const hours = Math.floor(minutes / 60);
    const duration = [hours ? hours + (hours === 1 ? " hour" : " hours") : "", minutes % 60 ? minutes % 60 + " min" : ""].filter(Boolean).join(" ");
    alerts[booking.id] = {
      title: remaining <= 0 ? "Checkout overdue" : "Checkout due in " + duration,
      message: remaining <= 0 ? "Guest is still checked in. Check whether they have left or need a stay extension." : "Guest should check out by the property's checkout deadline.",
      deadline: due
    };
  }
  return alerts;
}

function checkoutDeadline(date: string, from: string, to: string, formatter: Intl.DateTimeFormat) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const midnight = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== date) return NaN;
  const [hour, minute] = to.split(":").map(Number);
  // A checkout window crossing midnight ends on the following calendar day.
  const target = midnight + (to < from ? 86_400_000 : 0) + hour * 3_600_000 + minute * 60_000;
  let instant = target;
  for (let attempt = 0; attempt < 4; attempt++) {
    const parts = Object.fromEntries(formatter.formatToParts(instant).filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]));
    const represented = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    instant = target - (represented - instant);
  }
  return instant;
}
