import type { Reservation, Room } from "@/app/data/pms-data";
import type { ReservationForm, ReservationRoomDraft } from "./types";
import { addDays, reservationRoomNumbers, roomHasOverlap } from "./utils";
import { sameRoomType } from "@/app/lib/room-type-identity";

export function roomReadinessDescription(room: Room) {
  if (room.status === "Out of Order" || room.status === "Maintenance") return room.status;
  if (room.status === "Occupied" || room.housekeeping === "Occupied") return "Occupied now";
  if (room.housekeeping === "Dirty") return "Dirty — cleaning required before check-in";
  if (room.housekeeping === "WIP") return "Cleaning in progress — not ready for check-in";
  return "Clean";
}

export function roomCheckInError(room: Room, booking: Reservation | null) {
  // Editing an in-house guest must retain that guest's occupied room.
  if (booking?.status === "Checked-in" && reservationRoomNumbers(booking).includes(room.code)) return "";
  if (room.status !== "Available") return `Room ${room.code} is currently ${room.status.toLowerCase()} and cannot be checked in.`;
  if (room.housekeeping !== "Clean") return `Room ${room.code} must be clean before check-in.`;
  return "";
}

export function reservationRoomOptions({ line, form, booking, roomList, reservations }: {
  line: ReservationRoomDraft; form: ReservationForm; booking: Reservation | null;
  roomList: Room[]; reservations: Reservation[];
}) {
  const checkOut = form.isDayRoom ? addDays(form.checkIn, 1) : form.checkOut;
  const requiresRoomNow = form.checkInNow || form.status === "Checked-in";
  return roomList.filter(room => sameRoomType(room.roomTypeId, room.type, line.roomTypeId, line.roomType)).map(room => {
    const currentAssignment = line.roomNumber === room.code;
    let unavailableReason = "";
    if (!currentAssignment && (room.status === "Out of Order" || room.status === "Maintenance")) {
      unavailableReason = room.status;
    } else if (requiresRoomNow && roomCheckInError(room, booking)) {
      unavailableReason = "Not ready for check-in";
    } else if (!currentAssignment && roomHasOverlap(reservations, room.code, form.checkIn, checkOut, booking?.id)) {
      unavailableReason = "reserved for these dates";
    } else if (!currentAssignment && form.roomLines.some(other => other.id !== line.id && other.roomNumber === room.code)) {
      unavailableReason = "already selected";
    }
    const details = [room.code];
    if (currentAssignment) {
      details.push(booking && reservationRoomNumbers(booking).includes(room.code) ? "Current assignment" : "Selected");
    } else if (!unavailableReason && room.status === "Occupied") {
      details.push("Available after checkout");
    } else if (!unavailableReason && room.status === "Available" && room.housekeeping === "Clean") {
      details.push("Available");
    }
    if (unavailableReason) details.push(unavailableReason);
    details.push(roomReadinessDescription(room));
    return { room, currentAssignment, unavailableReason, label: details.join(" — ") };
  });
}
