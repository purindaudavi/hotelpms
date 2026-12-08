import type { PmsNotification } from "./notifications-api";

export class NotificationArrivalTracker {
  private initialized = false;
  private seen = new Set<string>();

  collect(notifications: PmsNotification[]) {
    const arrivals: PmsNotification[] = [];
    for (const item of notifications) {
      if (this.initialized && !item.read && !this.seen.has(item.id)) arrivals.push(item);
      this.seen.add(item.id);
    }
    while (this.seen.size > 2000) this.seen.delete(this.seen.values().next().value!);
    this.initialized = true;
    return arrivals.sort((left, right) => Date.parse(left.timestamp) - Date.parse(right.timestamp));
  }
}

// Keep the visible alert and the latest queued alerts; all others remain in the bell menu.
export function queueNotificationArrivals(queue: PmsNotification[], arrivals: PmsNotification[]) {
  const ids = new Set(queue.map(item => item.id));
  const next = [...queue, ...arrivals.filter(item => { if (ids.has(item.id)) return false; ids.add(item.id); return true; })];
  return next.length > 20 ? [next[0], ...next.slice(-19)] : next;
}
