import type { Room } from "@/app/data/pms-data";
import type { RoomIndicatorStatus } from "@/app/components/modules/settings/property/property-types";
import { roomStatusOptions } from "./property-theme";

// The left-hand room label describes the room now, even when viewing past or future dates.
export function roomIndicatorStatus(room: Room): RoomIndicatorStatus {
  if (room.status === "Out of Order") return "out_of_order";
  if (room.status === "Maintenance") return "maintenance";
  if (room.status === "Occupied" || room.housekeeping === "Occupied") return "occupied";
  if (room.housekeeping === "WIP") return "in_progress";
  if (room.housekeeping === "Dirty") return "dirty";
  return "available";
}

export function roomIndicatorLabel(room: Room) {
  const status = roomIndicatorStatus(room);
  return roomStatusOptions.find((option) => option.key === status)!.label;
}
