import type { RoomNow } from "@/app/lib/front-desk-overview-api";
import type { RoomIndicatorStatus } from "../settings/property/property-types";

const statuses: { key: RoomIndicatorStatus; label: string }[] = [
  { key: "available", label: "Clean" },
  { key: "dirty", label: "Dirty" },
  { key: "in_progress", label: "Cleaning" },
  { key: "occupied", label: "Occupied" },
  { key: "out_of_order", label: "Out of order" },
  { key: "maintenance", label: "Maintenance" }
];

export function groupRoomsNow(rooms: RoomNow[]) {
  return statuses.map(status => ({ ...status, rooms: rooms.filter(room => room.status === status.key)
    .sort((left, right) => left.code.localeCompare(right.code, undefined, { numeric: true })) }))
    .filter(group => group.key !== "maintenance" || group.rooms.length > 0);
}

export function createRoomsNowDemo(): RoomNow[] {
  const sample: Partial<Record<RoomIndicatorStatus, string[]>> = {
    available: ["104", "105", "108", "201", "205", "208", "302", "306", "308"],
    dirty: ["103", "202", "207", "305"],
    in_progress: ["106", "303"],
    occupied: ["101", "102", "107", "203", "206", "301", "307"],
    out_of_order: ["204"],
    maintenance: ["304"]
  };
  return statuses.flatMap(({ key }) => (sample[key] || []).map(code => ({ id: `demo-room-${code}`, code, status: key })));
}
