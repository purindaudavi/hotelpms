import type { Room } from "@/app/data/pms-data";
import { roomIndicatorStatus } from "@/app/lib/room-status";
import { roomStatusColor } from "@/app/lib/property-theme";
import { roomReadinessDescription } from "../room-readiness";

export function RoomReadinessNotice({ rooms }: { rooms: Room[] }) {
  const pending = rooms.filter(room => room.status === "Available" && ["Dirty", "WIP"].includes(room.housekeeping));
  if (!pending.length) return null;
  return <div role="status" aria-label="Room housekeeping readiness" className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
    <p className="font-semibold">Housekeeping status now</p>
    <div className="my-2 flex flex-wrap gap-2">
      {pending.slice(0, 10).map(room => <span key={room.id} className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 px-2 py-1">
        <RoomReadinessDot room={room} />{room.code}: {room.housekeeping === "Dirty" ? "Dirty" : "Cleaning in progress"}
      </span>)}
      {pending.length > 10 ? <span className="self-center">+{pending.length - 10} more in the room selector</span> : null}
    </div>
    <p>Reservations can be saved for these rooms. Check-in stays blocked until housekeeping marks them clean. Status reflects the room now, regardless of the reservation dates.</p>
  </div>;
}

export function SelectedRoomReadiness({ room }: { room?: Room }) {
  if (!room) return null;
  return <p className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-600" aria-label={`Room ${room.code} housekeeping status`}>
    <RoomReadinessDot room={room} />
    <span>{roomReadinessDescription(room)}</span>
  </p>;
}

function RoomReadinessDot({ room }: { room: Room }) {
  return <span aria-hidden="true" className="mt-0.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-slate-400/40" style={{ backgroundColor: roomStatusColor(roomIndicatorStatus(room)) }} />;
}
