"use client";

import { OnlinePaymentNotice } from "../../front-desk/components/online-payment-notice";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { canUseWorkspaceSearch } from "@/app/lib/workspace-search";
import { usePropertyAccess } from "@/app/components/property-access-gate";
import { businessBlocksVisible } from "@/app/lib/pms-features";
import { ChevronLeft, ChevronRight, Download, Eye, LayoutGrid, List, Pencil, Plus, RefreshCw, Share2 } from "lucide-react";
import { ViewModeSwitch } from "@/app/components/view-mode-switch";
import { type Reservation } from "@/app/data/pms-data";
import {
  allocationMetrics,
  businessBlockMetrics,
  validateBlockActivation
} from "@/app/lib/business-block-repository";
import {
  createBusinessBlock,
  getBookingsApiErrorMessage,
  getBusinessBlockDetails,
  getReservationDetails,
  getBusinessBlocks,
  transitionBusinessBlock,
  updateBusinessBlock
} from "@/app/lib/bookings-api";
import { createUuid } from "@/app/lib/record-ids";
import { ReservationDetailDrawer } from "../../front-desk/components/reservation-detail-drawer";
import { ReservationEditor } from "../../front-desk/components/reservation-editor";
import type { ReservationForm } from "../../front-desk/types";
import { useReservationActions } from "../../front-desk/use-reservation-actions";
import { useReservationEditorResources } from "../../front-desk/use-reservation-editor-resources";
import type { BookingTab, BusinessBlock, BusinessBlockAllocation, BusinessBlockLogEntry, BusinessBlockStatus, ReservationModuleProps } from "../types";
import { copyToClipboard, dateInRange, exportCsv, searchReservation, stayRange } from "../utils";
import { EmptyState, Field, Panel, ReservationPageFrame, SearchBox, SegmentedTabs, SelectInput, StatusPill, TextInput, ToolbarButton } from "../components/reservation-ui";
import { BusinessBlockForm } from "./business-block-form";
import { BusinessBlockDetailDrawer } from "./business-block-detail-drawer";
import { useCheckoutAlerts } from "@/app/components/hooks/use-checkout-alerts";
import type { CheckoutAlert, CheckoutAlerts } from "@/app/lib/checkout-alerts";
import { CheckoutAlertIndicator } from "../../front-desk/components/checkout-alert-indicator";

export function BookingsPage(props: ReservationModuleProps & { initialReference?: string; initialTab?: BookingTab }) {
  const { role } = usePropertyAccess();
  const frontDesk = role === "front_desk";
  const searchParams = useSearchParams();
  const searchIntent = searchParams.toString();
  const showBusinessBlocks = businessBlocksVisible && !frontDesk;
  const { propertyId, reservations, setReservations, roomList, setRoomList, setToast } = props;
  const checkoutAlerts = useCheckoutAlerts(propertyId, reservations);
  const { businessDate, homeCurrency, roomTypes, ratePlans, setRatePlans } = useReservationEditorResources(propertyId);
  const reservationActions = useReservationActions({ propertyId, businessDate, reservations, setReservations, roomList, setRoomList, ratePlans, setToast });
  const [blocks, setBlocks] = useState<BusinessBlock[]>([]);
  const [blockLogs, setBlockLogs] = useState<BusinessBlockLogEntry[]>([]);
  const [selectedTab, setTab] = useState<BookingTab>(props.initialTab ?? "reservations");
  const tab = showBusinessBlocks ? selectedTab : "reservations";
  const [query, setQuery] = useState(props.initialReference || "");
  const [dateFilter, setDateFilter] = useState<"checkIn" | "checkOut" | "reservationDate">("checkIn");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showAll, setShowAll] = useState(true);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);
  const [editingBookingId, setEditingBookingId] = useState<string | null>(null);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [reservationPrefill, setReservationPrefill] = useState<ReservationForm | null>(null);
  const [reservationModalOpen, setReservationModalOpen] = useState(false);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [blockFormOpen, setBlockFormOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(searchIntent);
    const sharedTab = params.get("view");
    const sharedDateFilter = params.get("dateFilter");
    const sharedRowsPerPage = Number(params.get("rowsPerPage"));
    const sharedPage = Number(params.get("page"));

    if (showBusinessBlocks && (sharedTab === "reservations" || sharedTab === "business-blocks")) setTab(sharedTab);
    setQuery(params.get("query") ?? props.initialReference ?? "");
    setPage(1);
    if (sharedDateFilter === "checkIn" || sharedDateFilter === "checkOut" || sharedDateFilter === "reservationDate") setDateFilter(sharedDateFilter);
    if (params.has("from")) setDateFrom(params.get("from") || "");
    if (params.has("to")) setDateTo(params.get("to") || "");
    if (params.has("status")) setStatusFilter(params.get("status") || "All");
    if (params.has("showAll")) setShowAll(params.get("showAll") !== "false");
    if ([10, 25, 50].includes(sharedRowsPerPage)) setRowsPerPage(sharedRowsPerPage);
    if (Number.isInteger(sharedPage) && sharedPage > 0) setPage(sharedPage);
  }, [searchIntent, showBusinessBlocks, props.initialReference]);

  useEffect(() => {
    if (!canUseWorkspaceSearch(role)) return;
    const params = new URLSearchParams(searchIntent);
    if (params.get("action") === "new-reservation") {
      setEditingBookingId(null); setSelectedBookingId(null); setReservationPrefill(null); setReservationModalOpen(true);
      return;
    }
    const recordId = params.get("open");
    if (!recordId || !/^[a-f\d]{24}$/i.test(recordId)) return;
    let current = true;
    setSelectedBookingId(null); setReservationModalOpen(false);
    void getReservationDetails(propertyId, recordId).then(details => {
      if (!current) return;
      setReservations(records => [...records.filter(record => record.id !== details.reservation.id), details.reservation]);
      setSelectedBookingId(details.reservation.id);
    }).catch(error => { if (current) setToast(getBookingsApiErrorMessage(error)); });
    return () => { current = false; };
  }, [searchIntent, role, propertyId, setReservations, setToast]);

  useEffect(() => {
    let cancelled = false;
    getBusinessBlocks(propertyId)
      .then((records) => {
        if (!cancelled) setBlocks(records);
      })
      .catch((error) => {
        if (!cancelled) setToast(getBookingsApiErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [propertyId, setToast]);

  const editingBooking = reservations.find((booking) => booking.id === editingBookingId) ?? null;
  const selectedBooking = reservations.find((booking) => booking.id === selectedBookingId) ?? null;
  const editingBlock = blocks.find((block) => block.id === editingBlockId) ?? null;
  const selectedBlock = blocks.find((block) => block.id === selectedBlockId) ?? null;
  const filteredReservations = useMemo(() => reservations.filter((booking) => searchReservation(booking, query) && (showAll || booking.checkIn >= businessDate) && (!(dateFrom || dateTo) || dateInRange(booking[dateFilter], dateFrom, dateTo))).sort((a, b) => b.reservationDate.localeCompare(a.reservationDate) || b.resNo.localeCompare(a.resNo)), [businessDate, dateFilter, dateFrom, dateTo, query, reservations, showAll]);
  const filteredBlocks = useMemo(() => blocks.filter((block) => {
    const searchable = [block.blockNumber, block.blockName, block.companyName, block.contactName, block.status].join(" ").toLowerCase();
    if (!searchable.includes(query.toLowerCase())) return false;
    if (statusFilter !== "All" && block.status !== statusFilter) return false;
    if (dateFrom && block.checkOut < dateFrom) return false;
    if (dateTo && block.checkIn > dateTo) return false;
    return true;
  }).sort((a, b) => b.checkIn.localeCompare(a.checkIn)), [blocks, dateFrom, dateTo, query, statusFilter]);
  const totalPages = Math.max(1, Math.ceil(filteredReservations.length / rowsPerPage));
  const visibleRows = filteredReservations.slice((page - 1) * rowsPerPage, page * rowsPerPage);

  useEffect(() => {
    if (!selectedBlockId) return;
    let cancelled = false;
    getBusinessBlockDetails(propertyId, selectedBlockId)
      .then((details) => {
        if (cancelled) return;
        setBlocks((current) => current.map((block) =>
          block.id === details.businessBlock.id ? details.businessBlock : block
        ));
        setBlockLogs((current) => [
          ...current.filter((entry) => entry.businessBlockId !== selectedBlockId),
          ...details.logs
        ]);
      })
      .catch((error) => {
        if (!cancelled) setToast(getBookingsApiErrorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [propertyId, selectedBlockId, setToast]);

  function resetFilters() { setQuery(""); setDateFrom(""); setDateTo(""); setStatusFilter("All"); setShowAll(true); setPage(1); setToast("Booking filters reset"); }
  function openReservationEditor(booking: Reservation | null = null) { setEditingBookingId(booking?.id ?? null); setReservationPrefill(null); setSelectedBookingId(null); setReservationModalOpen(true); }
  function closeReservationEditor() { setReservationModalOpen(false); setEditingBookingId(null); setReservationPrefill(null); }
  async function saveReservation(form: ReservationForm) {
    if (form.businessBlockId && form.businessBlockAllocationId) {
      const block = blocks.find((item) => item.id === form.businessBlockId);
      const allocation = block?.allocations.find((item) => item.id === form.businessBlockAllocationId);
      if (!block || block.status !== "Active" || !allocation) return { ok: false as const, error: "The linked Business Block allocation is no longer active." };
      const existing = reservations.find((item) => item.id === form.id);
      const requested = form.roomLines.length;
      const alreadyPicked = existing?.businessBlockId === block.id ? existing.reservationRooms?.length ?? existing.rooms : 0;
      if (requested - alreadyPicked > allocationMetrics(allocation, reservations).remaining) return { ok: false as const, error: "This Business Block allocation does not have enough remaining rooms." };
    }
    const result = await reservationActions.saveReservation(form);
    if (!result.ok) return result;
    if (form.businessBlockId) {
      const refreshed = await getBusinessBlockDetails(propertyId, form.businessBlockId);
      setBlocks((current) => current.map((block) => block.id === refreshed.businessBlock.id ? refreshed.businessBlock : block));
      setBlockLogs((current) => [
        ...current.filter((entry) => entry.businessBlockId !== form.businessBlockId),
        ...refreshed.logs
      ]);
    }
    if (!result.reservation.pendingStayExtension) {
      closeReservationEditor();
      setSelectedBookingId(result.reservation.id);
    }
    return result;
  }
  async function removeReservation(bookingId: string) {
    await reservationActions.removeReservation(bookingId);
    setSelectedBookingId(null);
    closeReservationEditor();
  }

  async function saveBlock(block: BusinessBlock) {
    const existing = blocks.find((item) => item.id === block.id);
    if (block.status === "Active") {
      const error = validateBlockActivation(block, blocks, reservations, Object.fromEntries(roomTypes.flatMap((type) => [[type.id, type.rooms.length], [type.name, type.rooms.length]])));
      if (error) return error;
    }
    try {
      let savedBlock = existing
        ? await updateBusinessBlock(propertyId, { ...block, status: existing.status })
        : await createBusinessBlock(propertyId, { ...block, status: "Tentative" });
      if (savedBlock.status !== block.status) {
        savedBlock = await changeBlockStatusRequest(savedBlock, block.status);
      }
      setBlocks((current) => [
        ...current.filter((item) => item.id !== savedBlock.id),
        savedBlock
      ]);
      setBlockFormOpen(false);
      setEditingBlockId(null);
      setSelectedBlockId(savedBlock.id);
      setToast(`Business block ${existing ? "updated" : "created"} in Cloud`);
    } catch (error) {
      return getBookingsApiErrorMessage(error);
    }
  }
  async function changeBlockStatus(block: BusinessBlock, status: BusinessBlockStatus) {
    if (status === "Active") { const error = validateBlockActivation(block, blocks, reservations, Object.fromEntries(roomTypes.flatMap((type) => [[type.id, type.rooms.length], [type.name, type.rooms.length]]))); if (error) { setToast(error); return; } }
    if (status === "Cancelled" && !window.confirm("Cancel this block? Linked reservations will remain unchanged.")) return;
    try {
      const next = await changeBlockStatusRequest(block, status);
      setBlocks((current) => current.map((item) => item.id === next.id ? next : item));
      setToast(`Business block changed to ${status}`);
    } catch (error) {
      setToast(getBookingsApiErrorMessage(error));
    }
  }
  function changeBlockStatusRequest(block: BusinessBlock, status: BusinessBlockStatus) {
    if (block.status === status) return Promise.resolve(block);
    if (status === "Active") return transitionBusinessBlock(propertyId, block.id, "activate");
    if (status === "Released") return transitionBusinessBlock(propertyId, block.id, "release");
    if (status === "Cancelled") return transitionBusinessBlock(propertyId, block.id, "cancel", "Cancelled from Destination Management System");
    if (status === "Completed") return transitionBusinessBlock(propertyId, block.id, "complete");
    return Promise.reject(new Error(`Status cannot change from ${block.status} to ${status}.`));
  }
  function releaseBlock(block: BusinessBlock) { if (!window.confirm("Release all unpicked rooms? Linked reservations will remain unchanged.")) return; void changeBlockStatus(block, "Released"); }
  function createReservationFromBlock(block: BusinessBlock, allocation: BusinessBlockAllocation) {
    const metrics = allocationMetrics(allocation, reservations); if (block.status !== "Active" || metrics.remaining < 1) { setToast("This allocation has no rooms available for pickup"); return; }
    const now = new Date().toISOString(); const type = roomTypes.find((item) => item.id === allocation.roomTypeId) ?? roomTypes[0];
    const prefill: ReservationForm = { businessBlockId: block.id, businessBlockAllocationId: allocation.id, title: "Select", bookingSource: "Travel Agent", bookingReference: block.blockNumber, travelAgentId: "", travelAgentName: "", travelAgentCommission: 0, tourNumber: "", groupName: block.blockName, status: "Confirmed", checkIn: block.checkIn, checkOut: block.checkOut, nights: Math.max(Math.round((new Date(`${block.checkOut}T00:00:00`).getTime() - new Date(`${block.checkIn}T00:00:00`).getTime()) / 86_400_000), 1), isDayRoom: false, ratePlanId: allocation.ratePlanId || ratePlans[0]?.id || "", currency: allocation.currency, mealPlan: allocation.mealPlan, refundable: true, cancellationPolicy: block.cancellationPolicy || "", roomLines: [{ id: createUuid(), roomTypeId: type.id, roomType: type.name, roomId: "", roomNumber: "", occupancy: "Double", bedType: "Bed Type", adults: Math.min(type.maxAdults, 2), children: 0, ratePlanId: allocation.ratePlanId || "", ratePlanName: allocation.ratePlanName || "", mealPlan: allocation.mealPlan, currency: allocation.currency, originalNightlyRate: allocation.negotiatedRate, effectiveNightlyRate: allocation.isComplimentary ? 0 : allocation.negotiatedRate, isFoc: allocation.isComplimentary, focReason: allocation.complimentaryReason || "", requiresManagerApproval: allocation.isComplimentary, businessBlockAllocationId: allocation.id, createdAt: now, updatedAt: now }], guest: "", phone: "", email: "", country: "Select Country", reservationRemarks: block.blockRemarks || "", guestRemarks: "", internalRemarks: block.internalRemarks || "", checkInNow: false, sendEmail: false };
    setReservationPrefill(prefill); setEditingBookingId(null); setSelectedBlockId(null); setReservationModalOpen(true);
  }

  function exportBookings() { exportCsv("reservations.csv", filteredReservations.map((booking) => ({ "Res No": booking.resNo, "Booking Ref": booking.bookingReference || booking.bookingRef || "", "Reservation Date": booking.reservationDate, "Check-In": booking.checkIn, "Check-Out": booking.checkOut, "No. of Rooms": booking.rooms, "Booking Source": booking.bookingSource || booking.source, "Travel Agent": booking.travelAgentName || "", Status: booking.status, "Booker Name": booking.guest, Phone: booking.phone, Email: booking.email, Country: booking.country, Currency: booking.currency || homeCurrency, Total: booking.total, Paid: booking.paid }))); setToast("Reservations CSV exported"); }
  function exportBlocks() { exportCsv("business-blocks.csv", filteredBlocks.map((block) => { const metrics = businessBlockMetrics(block, reservations); return { "Block No": block.blockNumber, "Block Name": block.blockName, Company: block.companyName, "Stay Dates": `${block.checkIn} - ${block.checkOut}`, Blocked: metrics.blocked, Picked: metrics.pickedUp, Remaining: metrics.remaining, "Cut-off": block.cutoffDate, Status: block.status }; })); setToast("Business blocks CSV exported"); }
  async function shareCurrentView() {
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("view", tab);
    if (query) url.searchParams.set("query", query);
    url.searchParams.set("dateFilter", dateFilter);
    if (dateFrom) url.searchParams.set("from", dateFrom);
    if (dateTo) url.searchParams.set("to", dateTo);
    url.searchParams.set("status", statusFilter);
    url.searchParams.set("showAll", String(showAll));
    url.searchParams.set("page", String(page));
    url.searchParams.set("rowsPerPage", String(rowsPerPage));
    const copied = await copyToClipboard(url.toString());
    setToast(copied ? "Current booking view link copied" : "Clipboard unavailable");
  }

  return <ReservationPageFrame>
    <div className="flex flex-wrap items-start justify-between gap-4"><h1 className="text-2xl font-semibold max-sm:sr-only">Bookings</h1><div className="flex flex-wrap gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-2 max-sm:[&>*:first-child]:col-span-2">{tab === "reservations" ? <ToolbarButton tone="dark" icon={<Plus className="h-4 w-4" />} onClick={() => openReservationEditor()}>Reservation</ToolbarButton> : <ToolbarButton tone="dark" icon={<Plus className="h-4 w-4" />} onClick={() => { setEditingBlockId(null); setBlockFormOpen(true); }}>Business Block</ToolbarButton>}<ToolbarButton tone="dark" icon={<Share2 className="h-4 w-4" />} onClick={() => void shareCurrentView()}>Share</ToolbarButton><ToolbarButton tone="dark" icon={<Download className="h-4 w-4" />} onClick={tab === "reservations" ? exportBookings : exportBlocks}>Export CSV</ToolbarButton></div></div>
    <div className="grid gap-4 max-sm:grid-cols-2 max-sm:gap-3 xl:grid-cols-[max-content_1fr_220px_220px_160px_max-content]"><div className="self-end max-sm:col-span-2"><SegmentedTabs tabs={!showBusinessBlocks ? [{ label: "Reservations", value: "reservations" }] : [{ label: "Reservations", value: "reservations" }, { label: "Business Blocks", value: "business-blocks" }]} value={tab} onChange={(next) => { setTab(next); setPage(1); }} className="w-fit max-sm:w-full max-sm:[&>button]:min-w-0 max-sm:[&>button]:flex-1 max-sm:[&>button]:px-3" /></div><Field label="Search" className="max-sm:col-span-2"><SearchBox value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search..." /></Field>{tab === "reservations" ? <Field label="Date Filter Type" className="max-sm:col-span-2"><SelectInput value={dateFilter} onChange={(event) => setDateFilter(event.target.value as typeof dateFilter)}><option value="checkIn">Check-In</option><option value="checkOut">Check-Out</option><option value="reservationDate">Reservation Date</option></SelectInput></Field> : <Field label="Status" className="max-sm:col-span-2"><SelectInput value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>{["All", "Tentative", "Active", "Released", "Cancelled", "Completed"].map((status) => <option key={status}>{status}</option>)}</SelectInput></Field>}<Field label="Date From" className="max-sm:min-w-0"><TextInput className="max-sm:min-w-0 max-sm:max-w-full" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></Field><Field label="Date To" className="max-sm:min-w-0"><TextInput className="max-sm:min-w-0 max-sm:max-w-full" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></Field><div className="flex items-end gap-2 max-sm:col-span-2 max-sm:[&>*]:flex-1 max-sm:[&>*]:justify-center">{tab === "reservations" ? <label className="flex h-11 items-center gap-2 rounded-md border border-line px-3 text-sm font-semibold"><input type="checkbox" checked={showAll} onChange={(event) => setShowAll(event.target.checked)} />Show all</label> : null}<ToolbarButton icon={<RefreshCw className="h-4 w-4" />} onClick={resetFilters}>Reset</ToolbarButton></div></div>

    {tab === "reservations" ? <ReservationsTable checkoutAlerts={checkoutAlerts} rows={visibleRows} businessDate={businessDate} onOpen={(id) => setSelectedBookingId(id)} /> : <BusinessBlocksTable blocks={filteredBlocks} reservations={reservations} businessDate={businessDate} onOpen={(id) => setSelectedBlockId(id)} onEdit={(id) => { setEditingBlockId(id); setBlockFormOpen(true); }} onStatus={(block, status) => changeBlockStatus(block, status)} onRelease={releaseBlock} />}
    {tab === "reservations" ? <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500 max-sm:flex-col max-sm:items-stretch max-sm:gap-4 max-sm:rounded-xl max-sm:bg-white max-sm:p-4">
      <div className="flex items-center gap-3 max-sm:whitespace-nowrap">Show<SelectInput aria-label="Reservations per page" value={rowsPerPage} onChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(1); }} className="w-24">{[10, 25, 50].map((size) => <option key={size}>{size}</option>)}</SelectInput>per page</div>
      <div className="flex items-center gap-3 max-sm:grid max-sm:w-full max-sm:grid-cols-[1fr_auto_1fr] max-sm:gap-2">
        <button disabled={page === 1} onClick={() => setPage((value) => value - 1)} className="rounded border px-4 py-2 disabled:opacity-50 max-sm:inline-flex max-sm:items-center max-sm:justify-start max-sm:gap-1 max-sm:border-0 max-sm:px-0 max-sm:py-3 max-sm:font-semibold max-sm:text-slate-700 max-sm:disabled:text-slate-400 max-sm:disabled:opacity-100"><ChevronLeft className="h-4 w-4 sm:hidden" />Previous</button>
        <span className="rounded bg-slate-950 px-4 py-2 font-semibold text-white max-sm:hidden">Page {page} of {totalPages}</span>
        <span aria-live="polite" className="rounded border border-line bg-white px-3 py-3 font-semibold text-ink sm:hidden">{page} / {totalPages}</span>
        <button disabled={page === totalPages} onClick={() => setPage((value) => value + 1)} className="rounded border px-4 py-2 disabled:opacity-50 max-sm:inline-flex max-sm:items-center max-sm:justify-end max-sm:gap-1 max-sm:border-0 max-sm:px-0 max-sm:py-3 max-sm:font-semibold max-sm:text-slate-700 max-sm:disabled:text-slate-400 max-sm:disabled:opacity-100">Next<ChevronRight className="h-4 w-4 sm:hidden" /></button>
      </div>
    </div> : null}

    {reservationModalOpen ? <ReservationEditor onRoomsChanged={setRoomList} propertyId={propertyId} booking={editingBooking} initialForm={reservationPrefill} reservations={reservations} roomList={roomList} roomTypes={roomTypes} businessBlocks={blocks} ratePlans={ratePlans} setRatePlans={setRatePlans} homeCurrency={homeCurrency} defaultDate={businessDate} onClose={closeReservationEditor} onSave={saveReservation} onDelete={removeReservation} setToast={setToast} /> : null}
    {selectedBooking ? <ReservationDetailDrawer key={selectedBooking.id} propertyId={propertyId} businessDate={businessDate} onRoomsChanged={setRoomList} booking={selectedBooking} onClose={() => setSelectedBookingId(null)} onEdit={openReservationEditor} onRetryEmail={() => reservationActions.deliverEmail(selectedBooking).then(() => undefined)} onUpdateReservation={(booking) => setReservations((current) => current.map((item) => item.id === booking.id ? booking : item))} setToast={setToast} /> : null}
    {showBusinessBlocks && blockFormOpen ? <BusinessBlockForm propertyId={propertyId} businessDate={businessDate} homeCurrency={homeCurrency} ratePlans={ratePlans} roomTypes={roomTypes} block={editingBlock} reservations={reservations} onClose={() => { setBlockFormOpen(false); setEditingBlockId(null); }} onSave={saveBlock} /> : null}
    {showBusinessBlocks && selectedBlock ? <BusinessBlockDetailDrawer block={selectedBlock} reservations={reservations} logs={blockLogs} onClose={() => setSelectedBlockId(null)} onEdit={() => { setEditingBlockId(selectedBlock.id); setBlockFormOpen(true); }} onStatus={(status) => changeBlockStatus(selectedBlock, status)} onRelease={() => releaseBlock(selectedBlock)} onCreateReservation={(allocation) => createReservationFromBlock(selectedBlock, allocation)} onOpenReservation={(id) => { setSelectedBlockId(null); setSelectedBookingId(id); }} setToast={setToast} /> : null}
  </ReservationPageFrame>;
}

function arrivalOverdueDays(booking: Reservation, businessDate: string) {
  const awaitingArrival = booking.status === "Confirmed" || booking.status === "Tentative";
  return awaitingArrival
    ? Math.round((Date.parse(`${businessDate}T00:00:00Z`) - Date.parse(`${booking.checkIn}T00:00:00Z`)) / 86_400_000)
    : 0;
}

function BookingStatus({ booking, businessDate, alert }: { booking: Reservation; businessDate: string; alert?: CheckoutAlert }) {
  const daysOverdue = arrivalOverdueDays(booking, businessDate);

  return <div className="flex flex-col items-start gap-1.5">
    <div className="relative inline-flex">
      <StatusPill status={booking.status} />
      <CheckoutAlertIndicator alert={alert} className="absolute -right-2 -top-1.5" />
    </div>
    <OnlinePaymentNotice booking={booking} />
    {daysOverdue > 0 ? <span
      className="inline-flex whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800"
      title={`Arrival was due ${booking.checkIn}. ${daysOverdue} ${daysOverdue === 1 ? "day" : "days"} overdue as of business date ${businessDate}. Review the reservation and update its dates or mark No Show if the guest did not arrive.`}
    >Arrival overdue · {daysOverdue} {daysOverdue === 1 ? "day" : "days"}</span> : null}
  </div>;
}

function BookingRowCard({ booking, businessDate, alert, onOpen }: { booking: Reservation; businessDate: string; alert?: CheckoutAlert; onOpen: () => void }) {
  const overdue = arrivalOverdueDays(booking, businessDate);
  return <div role="button" tabIndex={0} aria-label={`Open reservation ${booking.resNo} for ${booking.guest}`} onClick={onOpen} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onOpen(); } }} className="focus-ring cursor-pointer border-t border-line px-4 py-3 text-left active:bg-slate-50">
    <div className="flex items-center justify-between gap-3">
      <p className="min-w-0 truncate font-semibold">{booking.guest}</p>
      <span className="relative shrink-0"><StatusPill status={booking.status} /><CheckoutAlertIndicator alert={alert} className="absolute -right-2 -top-1.5" /></span>
    </div>
    <p className="mt-0.5 text-sm text-slate-700">{stayRange(booking.checkIn, booking.checkOut)} · {booking.rooms} {booking.rooms === 1 ? "room" : "rooms"}</p>
    <p className="mt-0.5 truncate text-xs text-slate-500">{booking.resNo} · {booking.travelAgentName || booking.bookingSource || booking.source}</p>
    {overdue > 0 ? <p className="mt-1 text-xs font-semibold text-[#b45309] dark:text-[#fcd34d]">Arrival overdue · {overdue} {overdue === 1 ? "day" : "days"}</p> : null}
    <OnlinePaymentNotice booking={booking} />
  </div>;
}

function ReservationsTable({ rows, businessDate, onOpen, checkoutAlerts }: { rows: Reservation[]; businessDate: string; onOpen: (id: string) => void; checkoutAlerts: CheckoutAlerts }) {
  const [mobileView, setMobileView] = useState<"cards" | "table">("cards");

  return <Panel title="Bookings" bodyClassName="p-0" className="max-sm:[&>div:first-child]:px-4 max-sm:[&>div:first-child]:pt-4" action={
    <ViewModeSwitch value={mobileView} onChange={setMobileView} className="sm:hidden" options={[
      { value: "cards", label: "Card view", icon: <LayoutGrid className="h-4 w-4" /> },
      { value: "table", label: "Table view", icon: <List className="h-4 w-4" /> }
    ]} />
  }>
    <div className={mobileView === "cards" ? "mt-3 sm:hidden" : "hidden"}>
      {rows.map((booking) => <BookingRowCard key={booking.id} booking={booking} businessDate={businessDate} alert={checkoutAlerts[booking.id]} onOpen={() => onOpen(booking.id)} />)}
    </div>
    <div className={`overflow-x-auto ${mobileView === "cards" ? "max-sm:hidden" : ""}`}><table className="min-w-[1820px] text-left text-sm"><thead><tr className="border-b border-line text-slate-500">{["Res No", "Booking Ref", "Reservation Date", "Check-In", "Check-Out", "No. of Rooms", "Booking Source", "Travel Agent", "Status", "Booker Name", "Phone", "Email", "Country", "Currency"].map((heading) => <th key={heading} className="px-5 py-4 font-semibold">{heading}</th>)}</tr></thead><tbody>{rows.map((booking) => <tr key={booking.id} onDoubleClick={() => onOpen(booking.id)} title="Double-click to open reservation details" className="cursor-pointer border-b border-line hover:bg-slate-50"><td className="px-5 py-3 font-medium">{booking.resNo}</td><td className="px-5 py-3">{booking.bookingReference || booking.bookingRef || "No booking reference"}</td><td className="px-5 py-3">{booking.reservationDate}</td><td className="px-5 py-3">{booking.checkIn}</td><td className="px-5 py-3">{booking.checkOut}</td><td className="px-5 py-3">{booking.rooms}</td><td className="px-5 py-3">{booking.bookingSource || booking.source}</td><td className="px-5 py-3">{booking.travelAgentName || "—"}</td><td className="px-5 py-3"><BookingStatus booking={booking} businessDate={businessDate} alert={checkoutAlerts[booking.id]} /></td><td className="px-5 py-3">{booking.guest}</td><td className="px-5 py-3">{booking.phone}</td><td className="px-5 py-3">{booking.email}</td><td className="px-5 py-3">{booking.country}</td><td className="px-5 py-3">{booking.currency || "Currency unavailable"}</td></tr>)}</tbody></table></div>{!rows.length ? <EmptyState>No bookings match the current filters.</EmptyState> : null}</Panel>; }

function BusinessBlocksTable({ blocks, reservations, businessDate, onOpen, onEdit, onStatus, onRelease }: { blocks: BusinessBlock[]; reservations: Reservation[]; businessDate: string; onOpen: (id: string) => void; onEdit: (id: string) => void; onStatus: (block: BusinessBlock, status: BusinessBlockStatus) => void; onRelease: (block: BusinessBlock) => void }) { return <Panel title="Business Blocks" subtitle={`${blocks.length} blocks found`} bodyClassName="p-0"><div className="overflow-x-auto"><table className="min-w-[1250px] text-left text-sm"><thead><tr className="border-b border-line text-slate-500">{["Block No.", "Block Name", "Company", "Stay Dates", "Blocked", "Picked", "Remaining", "Cut-off", "Status", "Actions"].map((heading) => <th key={heading} className="px-4 py-3">{heading}</th>)}</tr></thead><tbody>{blocks.map((block) => { const metrics = businessBlockMetrics(block, reservations); const due = block.status === "Active" && block.cutoffDate < businessDate; return <tr key={block.id} onDoubleClick={() => onOpen(block.id)} className="cursor-pointer border-b border-line hover:bg-slate-50"><td className="px-4 py-3 font-semibold">{block.blockNumber}</td><td className="px-4 py-3">{block.blockName}</td><td className="px-4 py-3">{block.companyName}</td><td className="px-4 py-3">{block.checkIn} – {block.checkOut}</td><td className="px-4 py-3">{metrics.blocked}</td><td className="px-4 py-3">{metrics.pickedUp}</td><td className="px-4 py-3">{metrics.remaining}</td><td className="px-4 py-3">{block.cutoffDate}{due ? <span className="ml-2 rounded bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800">Release due</span> : null}</td><td className="px-4 py-3">{block.status}</td><td className="px-4 py-3"><div className="flex gap-1"><SmallAction label="View" onClick={() => onOpen(block.id)} icon={<Eye className="h-4 w-4" />} /><SmallAction label="Edit" onClick={() => onEdit(block.id)} icon={<Pencil className="h-4 w-4" />} />{block.status === "Tentative" ? <SmallAction label="Activate" onClick={() => onStatus(block, "Active")} /> : null}{block.status === "Active" ? <><SmallAction label="Release" onClick={() => onRelease(block)} /><SmallAction label="Cancel" onClick={() => onStatus(block, "Cancelled")} /></> : null}</div></td></tr>; })}</tbody></table></div>{!blocks.length ? <EmptyState>No business blocks match the current filters.</EmptyState> : null}</Panel>; }
function SmallAction({ label, onClick, icon }: { label: string; onClick: () => void; icon?: React.ReactNode }) { return <button type="button" title={label} onDoubleClick={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onClick(); }} className="inline-flex items-center gap-1 rounded border border-line px-2 py-1 text-xs font-semibold">{icon}{label}</button>; }
