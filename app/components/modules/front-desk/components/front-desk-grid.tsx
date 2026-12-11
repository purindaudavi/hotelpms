import { useEffect, useId, useRef, useState } from "react";
import { OnlinePaymentNotice } from "./online-payment-notice";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Reservation, Room } from "@/app/data/pms-data";
import { statusDotClass, statusPillClass } from "../constants";
import { DeskColumn, DeskTab } from "../types";
import { bookingMatchesCell, cellClass, groupRooms, isHistoricalReservation, occupiedOnDate, reservationRoomNumbers, unassignedRoomCount } from "../utils";
import { IconButton } from "./controls";
import type { CheckoutAlert, CheckoutAlerts } from "@/app/lib/checkout-alerts";
import { CheckoutAlertIndicator } from "./checkout-alert-indicator";
import type { BusinessBlock } from "../../reservation/types";
import { roomTypeAvailability } from "@/app/lib/business-block-repository";
import { roomStatusColor, roomStatusOptions } from "@/app/lib/property-theme";
import { roomIndicatorLabel, roomIndicatorStatus } from "@/app/lib/room-status";

type FrontDeskGridProps = {
  columns: DeskColumn[];
  displayedDateRange: string;
  roomList: Room[];
  reservations: Reservation[];
  inventoryReservations: Reservation[];
  checkoutAlerts?: CheckoutAlerts;
  businessBlocks: BusinessBlock[];
  tab: DeskTab;
  dayUse: boolean;
  gridDays: number;
  gridStartDate: string;
  dayUseDate: string;
  onDayUseChange: (enabled: boolean) => void;
  onGridDaysChange: (days: number) => void;
  onGridStartDateChange: (date: string) => void;
  onDayUseDateChange: (date: string) => void;
  onPreviousRange: () => void;
  onNextRange: () => void;
  onBookingClick: (booking: Reservation) => void;
};

export function FrontDeskGrid({
  columns,
  displayedDateRange,
  roomList,
  reservations,
  inventoryReservations,
  checkoutAlerts = {},
  businessBlocks,
  tab,
  dayUse,
  gridDays,
  gridStartDate,
  dayUseDate,
  onDayUseChange,
  onGridDaysChange,
  onGridStartDateChange,
  onDayUseDateChange,
  onPreviousRange,
  onNextRange,
  onBookingClick
}: FrontDeskGridProps) {
  const [roomColoursOpen, setRoomColoursOpen] = useState(false);
  const [reservationColoursOpen, setReservationColoursOpen] = useState(false);
  const legendId = useId();
  const roomsByType = groupRooms(roomList);
  const scrollRef = useRef<HTMLDivElement>(null);
  const firstColumn = columns[0]?.key;

  // Phones show only a few days at once, so start with today next to the room names.
  useEffect(() => {
    const box = scrollRef.current;
    if (!box || !window.matchMedia("(max-width: 639px)").matches) return;
    const showToday = () => {
      const today = box.querySelector<HTMLElement>("th[data-today]");
      const rooms = box.querySelector<HTMLElement>("th");
      box.scrollLeft = today && rooms ? today.offsetLeft - rooms.offsetWidth : 0;
    };
    showToday();
    // Column widths change once the web font loads, so line it up again then.
    if (document.fonts.status !== "loaded") void document.fonts.ready.then(showToday);
  }, [firstColumn, columns.length, roomList.length]);

  return (
    <section className="front-desk-grid overflow-hidden rounded-lg border border-line bg-white shadow-sm max-sm:isolate" data-day-use={dayUse}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 max-sm:px-3">
        <div className="flex items-center gap-2 max-sm:w-full sm:flex-wrap">
          <IconButton label="Previous range" onClick={onPreviousRange}>
            <ChevronLeft className="h-4 w-4" />
          </IconButton>
          <div className="whitespace-nowrap rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold max-sm:min-w-0 max-sm:flex-1 max-sm:px-1 max-sm:text-center max-sm:text-[13px]">{displayedDateRange}</div>
          <IconButton label="Next range" onClick={onNextRange}>
            <ChevronRight className="h-4 w-4" />
          </IconButton>
        </div>

        <div className="flex flex-wrap items-center gap-3 max-sm:w-full max-sm:justify-between">
          <label className="flex items-center gap-2 text-sm font-semibold">
            Day Use
            <button
              type="button"
              aria-pressed={dayUse}
              onClick={() => onDayUseChange(!dayUse)}
              className={`h-7 w-12 rounded-full p-0.5 transition ${dayUse ? "bg-ink" : "bg-slate-200"}`}
            >
              <span className={`block h-6 w-6 rounded-full bg-white shadow transition ${dayUse ? "translate-x-5" : ""}`} />
            </button>
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <span className="max-sm:sr-only">Grid Days:</span>
            <select
              value={gridDays}
              onChange={(event) => onGridDaysChange(Number(event.target.value))}
              disabled={dayUse}
              className="focus-ring h-10 rounded-md border border-line bg-white px-3 text-sm font-normal disabled:bg-slate-100 disabled:text-slate-400"
            >
              <option value={7}>7 Days</option>
              <option value={15}>15 Days</option>
              <option value={30}>30 Days</option>
            </select>
          </label>
          <input
            type="date"
            value={dayUse ? dayUseDate : gridStartDate}
            onChange={(event) => {
              if (dayUse) onDayUseDateChange(event.target.value);
              else onGridStartDateChange(event.target.value);
            }}
            className="focus-ring h-10 rounded-md border border-line bg-white px-3 text-sm max-sm:w-full"
          />
        </div>
      </div>

      <div ref={scrollRef} className="table-scroll overflow-x-auto">
        <table className="w-max border-separate border-spacing-0 text-xs sm:w-auto sm:min-w-[1320px]">
          <thead>
            <tr>
              <th className="sticky left-0 max-sm:-left-px z-20 w-48 border-b border-r border-line bg-white px-3 py-3 max-sm:w-[104px] max-sm:min-w-[104px] max-sm:px-2 text-left font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1">
                  Rooms <ChevronDown className="h-3.5 w-3.5" />
                </span>
              </th>
              {columns.map((column) => (
                <th
                  key={column.key}
                  data-today={column.active || undefined}
                  className={`min-w-[64px] border-b border-r border-line px-1 py-2 sm:min-w-[86px] sm:px-3 text-center font-semibold ${
                    dayUse ? "bg-emerald-50" : column.active ? "bg-teal-100 text-slate-800" : column.weekend ? "bg-rose-50 text-rose-600" : "bg-white"
                  }`}
                >
                  <span className="block">{column.label}</span>
                  <span>{column.subLabel}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <SummaryRow label="Availability" columns={columns} roomList={roomList} reservations={inventoryReservations} businessBlocks={businessBlocks} dayUse={dayUse} />
            <SummaryRow label="Occupied" columns={columns} roomList={roomList} reservations={inventoryReservations} businessBlocks={businessBlocks} dayUse={dayUse} mode="occupied" />
            <SummaryRow label="Occupancy %" columns={columns} roomList={roomList} reservations={inventoryReservations} businessBlocks={businessBlocks} dayUse={dayUse} mode="occupancy" />
            <SummaryRow label="Total (All)" columns={columns} roomList={roomList} reservations={inventoryReservations} businessBlocks={businessBlocks} dayUse={dayUse} mode="total" />

            {roomsByType.map(({ type, rooms }) => (
              <RoomGroup
                key={type}
                type={type}
                rooms={rooms}
                columns={columns}
                reservations={reservations}
                inventoryReservations={inventoryReservations}
                checkoutAlerts={checkoutAlerts}
                businessBlocks={businessBlocks}
                tab={tab}
                dayUse={dayUse}
                onBookingClick={onBookingClick}
              />
            ))}
          </tbody>
        </table>
      </div>

      <div className="border-t border-line bg-slate-50 px-4 py-3 text-xs text-slate-700">
        <button type="button" aria-expanded={roomColoursOpen} aria-controls={`${legendId}-rooms`} onClick={() => setRoomColoursOpen((open) => !open)} className="focus-ring flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm font-semibold sm:hidden">
          Room colours <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform ${roomColoursOpen ? "rotate-180" : ""}`} />
        </button>
        <div id={`${legendId}-rooms`} className={roomColoursOpen ? "contents max-sm:block max-sm:pt-3" : "contents max-sm:hidden"}>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2" aria-label="Current room status colors">
          <span className="font-semibold max-sm:hidden">Current room status</span>
          {roomStatusOptions.map(({ key, label }) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-3 w-3 rounded-full ring-1 ring-slate-400/40" style={{ backgroundColor: roomStatusColor(key) }} />{label}
            </span>
          ))}
        </div>
        <p className="mt-2 text-center text-slate-500">Room indicators show current status and update every 30 seconds.</p>
        </div>
      </div>
      <div aria-label="Reservation status colors" className="flex min-h-20 flex-wrap items-center justify-center gap-4 border-t max-sm:min-h-0 max-sm:gap-x-3 max-sm:gap-y-2 border-line bg-slate-50 px-4 py-3 text-xs text-slate-700">
        <button type="button" aria-expanded={reservationColoursOpen} aria-controls={`${legendId}-reservations`} onClick={() => setReservationColoursOpen((open) => !open)} className="focus-ring flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm font-semibold sm:hidden">
          Reservation colours <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 transition-transform ${reservationColoursOpen ? "rotate-180" : ""}`} />
        </button>
        <div id={`${legendId}-reservations`} className={reservationColoursOpen ? "contents" : "contents max-sm:hidden"}>
        {Object.entries(statusDotClass).map(([status, className]) => (
          <span key={status} className="inline-flex items-center gap-1.5">
            <span className={`h-3 w-3 rounded-full ${className}`} />
            {status}
          </span>
        ))}
        </div>
      </div>
    </section>
  );
}

function SummaryRow({
  label,
  columns,
  roomList,
  reservations,
  businessBlocks,
  dayUse,
  mode = "availability"
}: {
  label: string;
  columns: DeskColumn[];
  roomList: Room[];
  reservations: Reservation[];
  businessBlocks: BusinessBlock[];
  dayUse: boolean;
  mode?: "availability" | "occupied" | "occupancy" | "total";
}) {
  return (
    <tr className="text-slate-500">
      <td className="sticky left-0 max-sm:-left-px z-10 border-b border-r border-line bg-slate-50 px-3 py-2 font-semibold max-sm:px-2">
        {label === "Availability" ? <ChevronDown className="mr-1 inline h-3.5 w-3.5" /> : null}
        {label}
      </td>
      {columns.map((column) => {
        const sellableRooms = roomList.filter((room) => room.status !== "Out of Order" && room.status !== "Maintenance");
        const occupied = occupiedOnDate(sellableRooms, reservations, column.date, dayUse);
        const available = availabilityAcrossTypes(sellableRooms, reservations, businessBlocks, column.date);
        const occupancy = Math.round((occupied / Math.max(sellableRooms.length, 1)) * 100);
        const value = mode === "occupied" ? occupied : mode === "occupancy" ? `${occupancy}%` : mode === "total" ? `${available} / ${occupied} (${occupancy}%)` : available;
        return (
          <td key={`${label}-${column.key}`} className={cellClass(column, dayUse, "border-b border-r border-line px-1 py-2 text-center sm:px-3")}>
            {value}
          </td>
        );
      })}
    </tr>
  );
}

function RoomGroup({
  type,
  rooms,
  columns,
  reservations,
  inventoryReservations,
  checkoutAlerts = {},
  businessBlocks,
  tab,
  dayUse,
  onBookingClick
}: {
  type: string;
  rooms: Room[];
  columns: DeskColumn[];
  reservations: Reservation[];
  inventoryReservations: Reservation[];
  checkoutAlerts?: CheckoutAlerts;
  businessBlocks: BusinessBlock[];
  tab: DeskTab;
  dayUse: boolean;
  onBookingClick: (booking: Reservation) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const roomTypeId = rooms[0]?.roomTypeId;
  const unassignedBookings = reservations.filter((booking) => unassignedRoomCount(booking, type, roomTypeId) > 0
    && columns.some((column) => bookingMatchesCell(booking, column.date, tab, dayUse)));
  const unassignedGroups = [
    { key: "assignment", label: "Needs room assignment", bookings: unassignedBookings.filter((booking) => !isHistoricalReservation(booking)) },
    { key: "history", label: "Unassigned history", bookings: unassignedBookings.filter(isHistoricalReservation) }
  ];

  return (
    <>
      <tr>
        <td className="sticky left-0 max-sm:-left-px z-10 border-b border-r border-line bg-slate-100 px-3 py-2 font-semibold max-sm:px-2">
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded((open) => !open)} className="focus-ring block w-full text-left font-semibold">
            <ChevronDown aria-hidden="true" className={`mr-1 inline h-3.5 w-3.5 transition-transform ${expanded ? "" : "-rotate-90"}`} />
            {type}
          </button>
        </td>
        {columns.map((column) => {
          const sellableRooms = rooms.filter((room) => room.status !== "Out of Order" && room.status !== "Maintenance");
          const available = roomTypeAvailability(type, column.date, sellableRooms.length, inventoryReservations, businessBlocks, undefined, roomTypeId);
          return (
            <td key={`${type}-${column.key}`} className={cellClass(column, dayUse, "border-b border-r border-line bg-slate-100 px-3 py-2 text-center font-semibold")}>
              {available}/{sellableRooms.length}
            </td>
          );
        })}
      </tr>
      {expanded ? <>
      {unassignedGroups.filter((group) => group.bookings.length > 0).map((group) => (
        <tr key={group.key}>
          <td className="sticky left-0 max-sm:-left-px z-10 border-b border-r border-line bg-slate-50 px-3 py-2 font-semibold text-slate-700">
            {group.label}
          </td>
          {columns.map((column) => {
            const bookings = group.bookings.filter((booking) => bookingMatchesCell(booking, column.date, tab, dayUse));
            return (
              <td key={"unassigned-" + type + "-" + column.key} className={cellClass(column, dayUse, "border-b border-r border-line px-1.5 py-1.5 align-top")}>
                <div className="flex flex-col items-start gap-1">
                  {bookings.map((booking) => (
                    <div key={booking.id} className="space-y-0.5">
                      <BookingPill alert={checkoutAlerts[booking.id]} booking={booking} onClick={() => onBookingClick(booking)} />
                      {group.key === "history" ? (
                        <span className="text-[10px] text-slate-500">{booking.status}</span>
                      ) : unassignedRoomCount(booking, type, roomTypeId) > 1 ? (
                        <span className="text-[10px] text-slate-500">{unassignedRoomCount(booking, type, roomTypeId)} rooms to assign</span>
                      ) : null}
                      <OnlinePaymentNotice booking={booking} />
                    </div>
                  ))}
                </div>
              </td>
            );
          })}
        </tr>
      ))}
      {rooms.map((room) => (
        <tr key={room.id}>
          <td className="sticky left-0 max-sm:-left-px z-10 border-b border-r border-line bg-white px-3 py-2 font-semibold text-slate-700 max-sm:px-2">
            <span className="inline-flex items-center gap-2" title={`Room ${room.code}: ${roomIndicatorLabel(room)} (current status)`}>
              <span role="img" aria-label={`${room.code}: ${roomIndicatorLabel(room)}`} className="inline-block h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-slate-400/40" style={{ backgroundColor: roomStatusColor(roomIndicatorStatus(room)) }} />
              <span className="max-sm:whitespace-nowrap">Room {room.code}</span>
            </span>
            <span className="mt-0.5 block text-[10px] sm:pl-[22px] font-normal text-slate-500">{roomIndicatorLabel(room)}</span>
          </td>
          {columns.map((column) => {
            const bookings = reservations.filter((booking) => reservationRoomNumbers(booking, column.date).includes(room.code) && bookingMatchesCell(booking, column.date, tab, dayUse))
              .sort((a, b) => Number(isHistoricalReservation(a)) - Number(isHistoricalReservation(b)));
            return (
              <td key={`${room.id}-${column.key}`} className={cellClass(column, dayUse, "h-11 border-b border-r border-line px-1.5 py-1 align-middle")}>
                <div className="flex min-w-0 flex-col items-start gap-1">
                  {bookings.map((booking) => (
                    <BookingPill alert={checkoutAlerts[booking.id]} key={`${booking.id}-${column.key}`} booking={booking} onClick={() => onBookingClick(booking)} />
                  ))}
                </div>
              </td>
            );
          })}
        </tr>
      ))}
      </> : null}
    </>
  );
}

function availabilityAcrossTypes(roomList: Room[], reservations: Reservation[], blocks: BusinessBlock[], date: string) {
  return groupRooms(roomList).reduce((sum, group) => sum + roomTypeAvailability(group.type, date, group.rooms.length, reservations, blocks, undefined, group.rooms[0]?.roomTypeId), 0);
}

function BookingPill({ booking, onClick, alert }: { booking: Reservation; onClick: () => void; alert?: CheckoutAlert }) {
  const icon = (booking.bookingSource ?? booking.source) === "Travel Agent" ? "TA" : "A";

  return (
    <div className="relative inline-flex max-w-full">
      <button
        type="button"
        onClick={onClick}
        className={`flex h-8 max-w-[104px] items-center gap-1 sm:h-7 sm:max-w-[132px] overflow-hidden rounded px-1.5 text-left text-xs font-semibold text-white shadow-sm ${statusPillClass[booking.status]}`}
        title={`${booking.guest} - ${booking.resNo} - ${booking.status} - ${booking.checkIn} to ${booking.checkOut}`}
        aria-label={`${booking.guest}, ${booking.status}, ${booking.resNo}`}
      >
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-orange-500 text-[10px] text-white">{icon}</span>
        <span className="truncate">{booking.guest}</span>
      </button>
      <CheckoutAlertIndicator alert={alert} className="absolute -right-1.5 -top-1.5" />
    </div>
  );
}
