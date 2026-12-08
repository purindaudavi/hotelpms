"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Reservation } from "@/app/data/pms-data";
import { FrontDeskGrid } from "./components/front-desk-grid";
import { FrontDeskToolbar } from "./components/front-desk-toolbar";
import { ReservationDetailDrawer } from "./components/reservation-detail-drawer";
import { ReservationEditor } from "./components/reservation-editor";
import { ReservationListView } from "./components/reservation-list-view";
import { DeskTab, FrontDeskProps, ReservationForm } from "./types";
import { addDays, buildDeskColumns, longDate } from "./utils";
import { useReservationActions, type ReservationSaveResult } from "./use-reservation-actions";
import { useReservationEditorResources } from "./use-reservation-editor-resources";
import { getBookingsApiErrorMessage, getBusinessBlocks } from "@/app/lib/bookings-api";
import type { BusinessBlock } from "../reservation/types";
import { useCheckoutAlerts } from "@/app/components/hooks/use-checkout-alerts";
import { getRoomCatalog, getRoomsApiErrorMessage } from "@/app/lib/rooms-api";
import { useVisibleAutoRefresh } from "@/app/lib/use-visible-auto-refresh";

export function FrontDeskPage({ propertyId, reservations, setReservations, roomList, setRoomList, setToast }: FrontDeskProps) {
  const router = useRouter();
  const checkoutAlerts = useCheckoutAlerts(propertyId, reservations);
  const { businessDate, homeCurrency, roomTypes, ratePlans, setRatePlans } = useReservationEditorResources(propertyId);
  const [businessBlocks, setBusinessBlocks] = useState<BusinessBlock[]>([]);
  const [tab, setTab] = useState<DeskTab>("Front Desk");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [gridDays, setGridDays] = useState(15);
  const [dayUse, setDayUse] = useState(false);
  const [gridStartDate, setGridStartDate] = useState(addDays(businessDate, -5));
  const [dayUseDate, setDayUseDate] = useState(businessDate);
  const [editingBooking, setEditingBooking] = useState<Reservation | null>(null);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const roomRefreshPaused = useRef(false);
  roomRefreshPaused.current = modalOpen || selectedBookingId !== null;
  const refreshRoomStatus = useCallback(async (quiet: boolean, signal: AbortSignal) => {
    try {
      const catalog = await getRoomCatalog(propertyId, signal);
      if (signal.aborted || roomRefreshPaused.current) return false;
      setRoomList(catalog.rooms);
      return true;
    } catch (error) {
      if (!signal.aborted && !quiet) setToast(getRoomsApiErrorMessage(error));
      return false;
    }
  }, [propertyId, setRoomList, setToast]);
  useVisibleAutoRefresh(refreshRoomStatus, { intervalMs: 30_000, enabled: tab === "Front Desk", paused: roomRefreshPaused });

  useEffect(() => {
    let cancelled = false;
    getBusinessBlocks(propertyId)
      .then((records) => {
        if (!cancelled) setBusinessBlocks(records);
      })
      .catch((error) => {
        if (!cancelled) setToast(getBookingsApiErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [propertyId, setToast]);

  const selectedBooking = reservations.find((booking) => booking.id === selectedBookingId) ?? null;
  const sources = useMemo(() => ["All", ...Array.from(new Set(reservations.map((booking) => booking.bookingSource ?? booking.source)))], [reservations]);
  const columns = useMemo(() => buildDeskColumns({ dayUse, dayUseDate, gridDays, gridStartDate, businessDate }), [businessDate, dayUse, dayUseDate, gridDays, gridStartDate]);
  const displayedDateRange = dayUse ? `${longDate(dayUseDate)} - ${longDate(dayUseDate)}` : `${longDate(columns[0]?.date ?? gridStartDate)} - ${longDate(columns.at(-1)?.date ?? gridStartDate)}`;
  const filteredReservations = reservations.filter((booking) => sourceFilter === "All" || (booking.bookingSource ?? booking.source) === sourceFilter);
  const reservationActions = useReservationActions({ propertyId, businessDate, reservations, setReservations, roomList, setRoomList, ratePlans, setToast });

  async function saveReservation(form: ReservationForm): Promise<ReservationSaveResult> {
    const result = await reservationActions.saveReservation(form);
    if (!result.ok) return result;
    setSelectedBookingId((current) => current === result.reservation.id ? result.reservation.id : current);
    if (!result.reservation.pendingStayExtension) closeReservationEditor();
    return result;
  }

  async function removeReservation(bookingId: string) {
    await reservationActions.removeReservation(bookingId);
    setSelectedBookingId((current) => current === bookingId ? null : current);
    closeReservationEditor();
  }

  function openReservationEditor(booking: Reservation | null = null) { setEditingBooking(booking); if (booking) setSelectedBookingId(null); setModalOpen(true); }
  function closeReservationEditor() { setModalOpen(false); setEditingBooking(null); }

  return <main className="pms-page pms-card-stack">
    <FrontDeskToolbar tab={tab} onTabChange={(next) => { setTab(next); setSelectedBookingId(null); }} sourceFilter={sourceFilter} onSourceFilterChange={setSourceFilter} sources={sources} showSourceFilter={tab === "Front Desk"} onOpenReservation={() => openReservationEditor()} onOpenBusinessBlocks={() => router.push(`/properties/${propertyId}/reservation/business-blocks`)} />
    {tab === "Front Desk" ? <FrontDeskGrid checkoutAlerts={checkoutAlerts} columns={columns} displayedDateRange={displayedDateRange} roomList={roomList} reservations={filteredReservations} inventoryReservations={reservations} businessBlocks={businessBlocks} tab={tab} dayUse={dayUse} gridDays={gridDays} gridStartDate={gridStartDate} dayUseDate={dayUseDate} onDayUseChange={setDayUse} onGridDaysChange={setGridDays} onGridStartDateChange={setGridStartDate} onDayUseDateChange={setDayUseDate} onPreviousRange={() => dayUse ? setDayUseDate(addDays(dayUseDate, -1)) : setGridStartDate(addDays(gridStartDate, -gridDays))} onNextRange={() => dayUse ? setDayUseDate(addDays(dayUseDate, 1)) : setGridStartDate(addDays(gridStartDate, gridDays))} onBookingClick={openReservationEditor} />
      : <ReservationListView checkoutAlerts={checkoutAlerts} key={tab} tab={tab} reservations={reservations} businessDate={businessDate} onBookingSelect={(booking) => setSelectedBookingId(booking.id)} setToast={setToast} />}
    {selectedBooking ? <ReservationDetailDrawer key={selectedBooking.id} propertyId={propertyId} businessDate={businessDate} onRoomsChanged={setRoomList} booking={selectedBooking} onClose={() => setSelectedBookingId(null)} onEdit={openReservationEditor} onRetryEmail={() => reservationActions.deliverEmail(selectedBooking)} onSendReminder={() => reservationActions.sendManualEmail(selectedBooking, "reminder")} onSendGeneral={(to, subject, message) => reservationActions.sendManualEmail(selectedBooking, "general", { to, subject, message })} onUpdateReservation={(booking) => setReservations((current) => current.map((item) => item.id === booking.id ? booking : item))} setToast={setToast} /> : null}
    {modalOpen ? <ReservationEditor onRoomsChanged={setRoomList} propertyId={propertyId} booking={editingBooking} reservations={reservations} roomList={roomList} roomTypes={roomTypes} businessBlocks={businessBlocks} ratePlans={ratePlans} setRatePlans={setRatePlans} homeCurrency={homeCurrency} defaultDate={dayUse ? dayUseDate : businessDate} onClose={closeReservationEditor} onSave={saveReservation} onDelete={removeReservation} setToast={setToast} /> : null}
  </main>;
}
