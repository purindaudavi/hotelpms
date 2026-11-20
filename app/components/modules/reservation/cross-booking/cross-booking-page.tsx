"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, RefreshCw } from "lucide-react";
import type { Reservation, ReservationRoom, Room } from "@/app/data/pms-data";
import { getApiErrorMessage } from "@/app/lib/api";
import { getBookingsApiErrorMessage, getReservations, reassignReservationRoom, swapReservationRooms } from "@/app/lib/bookings-api";
import { getRoomCatalog, type RoomCatalog } from "@/app/lib/rooms-api";
import { addDays, bookingCoversDate, reservationAssignments } from "../../front-desk/utils";
import { Field, Panel, ReservationPageFrame, SearchBox, SelectInput, TextInput, ToolbarButton } from "../components/reservation-ui";
import type { ReservationModuleProps } from "../types";

const inventoryStatuses = new Set(["Confirmed", "Tentative", "Checked-in", "Blocked"]);

type MoveData = { bookings: Reservation[]; catalog: RoomCatalog };
type Assignment = { booking: Reservation; line: ReservationRoom };

export function CrossBookingPage({ propertyId, setReservations, setToast }: ReservationModuleProps) {
  const [data, setData] = useState<MoveData>();
  const [date, setDate] = useState("");
  const [search, setSearch] = useState("");
  const [lineId, setLineId] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [moveError, setMoveError] = useState("");
  const [result, setResult] = useState("");
  const submitting = useRef(false);
  const demo = propertyId === "demo";

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([getReservations(propertyId, controller.signal), getRoomCatalog(propertyId)])
      .then(([bookings, catalog]) => {
        if (!controller.signal.aborted) {
          setData({ bookings, catalog });
          setReservations(bookings);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(getApiErrorMessage(error, "Could not load rooms or reservations. Refresh to try again."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [propertyId, reload, setReservations]);

  const needle = search.trim().toLowerCase();
  const assignments = (data?.bookings ?? []).flatMap((booking) => {
    if (booking.status !== "Confirmed" || (date && !bookingCoversDate(booking, date, false))) return [];
    return (booking.reservationRooms ?? [])
      .filter((line) => line.roomId && [line.roomNumber, booking.resNo, booking.guest].some((value) => value.toLowerCase().includes(needle)))
      .map((line) => ({ line, booking }));
  });
  const selected = assignments.find(({ line }) => line.id === lineId);
  const eligibleRooms = selected && data ? roomsOfSameType(data.catalog, selected) : [];
  const destinations = selected && data ? eligibleRooms.filter((room) => roomAvailableForStay(data.bookings, selected.booking, room)) : [];
  const swaps = selected && data ? swapOptions(data, selected, eligibleRooms) : [];
  const destination = destinations.find((room) => room.id === destinationId);
  const swap = swaps.find(({ line }) => `swap:${line.id}` === destinationId);

  function clearSelection() {
    setLineId("");
    setDestinationId("");
    setMoveError("");
    setResult("");
  }

  function refresh() {
    clearSelection();
    setLoading(true);
    setLoadError("");
    setReload((value) => value + 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || (!destination && !swap) || !data || submitting.current || demo || loading || loadError) return;
    const { booking, line } = selected;
    submitting.current = true;
    setSaving(true);
    setMoveError("");
    try {
      const assignment = { room_line_id: line.id, from_physical_room_id: line.roomId, expected_version: booking.version ?? 0 };
      const saved = swap
        ? await swapReservationRooms(propertyId, booking.id, { ...assignment, other: {
            reservation_id: swap.booking.id, room_line_id: swap.line.id,
            from_physical_room_id: swap.line.roomId, expected_version: swap.booking.version ?? 0
          } })
        : [await reassignReservationRoom(propertyId, booking.id, { ...assignment, to_physical_room_id: destination!.id })];
      const updated = new Map(saved.map((item) => [item.id, item]));
      const applyUpdates = (items: Reservation[]) => items.map((item) => updated.get(item.id) ?? item);
      setData({ ...data, bookings: applyUpdates(data.bookings) });
      setReservations(applyUpdates);
      clearSelection();
      const message = swap
        ? `Swapped ${line.roomNumber} and ${swap.line.roomNumber} for ${booking.resNo} and ${swap.booking.resNo}.`
        : `${booking.resNo} moved from ${line.roomNumber} to ${destination!.code}.`;
      setResult(message);
      setToast(message);
    } catch (error) {
      setMoveError(getBookingsApiErrorMessage(error));
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <ReservationPageFrame>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-semibold">
            <ArrowRight className="h-6 w-6" aria-hidden="true" />
            Cross Booking
          </h1>
          <p className="mt-2 text-sm text-slate-500">Move a confirmed reservation or swap rooms between two confirmed reservations awaiting check-in.</p>
        </div>
        <ToolbarButton icon={<RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />} onClick={refresh} disabled={loading || saving}>Refresh</ToolbarButton>
      </div>

      {loadError && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}</p>}
      {result && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{result}</p>}

      <Panel title="Move or swap a room">
        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-[minmax(10rem,14rem)_1fr]">
            <Field label="Stay date">
              <TextInput type="date" value={date} disabled={saving} onChange={(event) => { setDate(event.target.value); clearSelection(); }} />
            </Field>
            <Field label="Find a reservation">
              <SearchBox value={search} disabled={saving} onChange={(event) => { setSearch(event.target.value); clearSelection(); }} placeholder="Room, reservation number or guest name" />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Current room and reservation">
              <SelectInput value={lineId} required disabled={loading || saving || Boolean(loadError)}
                onChange={(event) => { clearSelection(); setLineId(event.target.value); }}>
                <option value="">{loading ? "Loading confirmed reservations..." : "Select a confirmed reservation"}</option>
                {assignments.map(({ line, booking }) => <option key={line.id} value={line.id}>{line.roomNumber} · {booking.resNo} · {booking.guest}</option>)}
              </SelectInput>
            </Field>
            <Field label="Move or swap with">
              <SelectInput value={destinationId} required disabled={(!destinations.length && !swaps.length) || loading || saving || Boolean(loadError)}
                onChange={(event) => { setDestinationId(event.target.value); setMoveError(""); }}>
                <option value="">Choose a room or reservation</option>
                {destinations.length > 0 && <optgroup label="Available rooms">
                {destinations.map((room) => <option key={room.id} value={room.id}>{room.code} · {room.type}</option>)}
                </optgroup>}
                {swaps.length > 0 && <optgroup label="Swap rooms with a confirmed reservation">
                  {swaps.map(({ line, booking }) => <option key={line.id} value={`swap:${line.id}`}>
                    {line.roomNumber} · {booking.resNo} · {booking.guest}
                  </option>)}
                </optgroup>}
              </SelectInput>
            </Field>
          </div>

          {!loading && !loadError && !assignments.length && <p className="text-sm text-slate-500">No confirmed reservations with assigned rooms match your search.</p>}
          {selected && <div className="rounded-md border border-line bg-slate-50 p-4 text-sm">
            <p className="font-semibold">{selected.booking.resNo} · {selected.booking.guest}</p>
            <p className="mt-1 text-slate-600">{selected.booking.isDayRoom ? `Day use · ${selected.booking.checkIn}` : `${selected.booking.checkIn} to ${selected.booking.checkOut}`} · {selected.line.roomType}</p>
            {swap && <p className="mt-2 font-semibold">{selected.booking.resNo} moves to {swap.line.roomNumber}. {swap.booking.resNo} moves to {selected.line.roomNumber}.</p>}
            <p className="mt-2 text-slate-600">{swap ? `The other stay is ${stayDates(swap.booking)}. Both stays are checked before saving.`
              : destinations.length || swaps.length ? "Availability is checked for the full stay when you save." : "No room of this type is available to move or swap for the full stay."}</p>
          </div>}
          {moveError && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{moveError}</p>}
          {demo && <p className="text-sm text-slate-500">Sign in to your property to reassign reservations.</p>}
          <ToolbarButton type="submit" tone="dark" disabled={demo || loading || saving || Boolean(loadError) || !selected || (!destination && !swap)}>
            {swap ? (saving ? "Swapping rooms..." : "Swap rooms") : (saving ? "Moving reservation..." : "Move reservation")}
          </ToolbarButton>
        </form>
      </Panel>
    </ReservationPageFrame>
  );
}

function stayDates(booking: Reservation) {
  return booking.isDayRoom ? `${booking.checkIn} (day use)` : `${booking.checkIn} to ${booking.checkOut}`;
}

function roomsOfSameType(catalog: RoomCatalog, { line, booking }: Assignment) {
  const roomType = catalog.roomTypes.find((type) => type.id === line.roomTypeId && type.active !== false);
  if (!roomType) return [];
  const assignedIds = new Set(booking.reservationRooms?.map((room) => room.roomId));
  const typeRoomCodes = new Set(roomType.rooms);
  return catalog.rooms.filter((room) => room.type === roomType.name && typeRoomCodes.has(room.code)
    && room.status !== "Maintenance" && room.status !== "Out of Order" && !assignedIds.has(room.id));
}

function roomAvailableForStay(bookings: Reservation[], booking: Reservation, room: Room, released?: Assignment) {
  const end = booking.isDayRoom || booking.checkIn === booking.checkOut ? addDays(booking.checkIn, 1) : booking.checkOut;
  return !bookings.some((other) => {
    if (other.id === booking.id || !inventoryStatuses.has(other.status)) return false;
    const remaining = released?.booking.id === other.id
      ? { ...other, room: "", reservationRooms: other.reservationRooms?.filter((line) => line.id !== released.line.id) }
      : other;
    return reservationAssignments(remaining).some((item) => item.roomNumber === room.code && item.start < end && item.end > booking.checkIn);
  });
}

function swapOptions({ bookings, catalog }: MoveData, selected: Assignment, eligibleRooms: Room[]) {
  const targets = new Map(eligibleRooms.map((room) => [room.id, room]));
  return bookings.flatMap((booking) => {
    if (booking.id === selected.booking.id || booking.status !== "Confirmed") return [];
    return (booking.reservationRooms ?? []).flatMap((line) => {
      const target = targets.get(line.roomId);
      if (!target || line.roomTypeId !== selected.line.roomTypeId) return [];
      const other = { booking, line };
      const source = roomsOfSameType(catalog, other).find((room) => room.id === selected.line.roomId);
      return source && roomAvailableForStay(bookings, selected.booking, target, other)
        && roomAvailableForStay(bookings, booking, source, selected) ? [other] : [];
    });
  });
}
