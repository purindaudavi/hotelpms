import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePropertyAccess } from "@/app/components/property-access-gate";
import { Maximize2, Minimize2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Reservation, ReservationStatus, Room } from "@/app/data/pms-data";
import { createUuid } from "@/app/lib/record-ids";
import { isValidEmail } from "@/app/lib/reservation-email";
import { createRatePlan, getPlanRate } from "../rate-plans";
import { createRatePlanRecord, getDefaultRateSuggestions, getRateQuote, getRatesApiErrorMessage } from "@/app/lib/rates-api";
import { addDays, bookingToForm, daysBetween, parseDate, roomHasOverlap, toISODate } from "../utils";
import { RatePlan, ReservationForm, ReservationRoomDraft } from "../types";
import { IconButton } from "./controls";
import { CheckoutReviewDialog } from "./checkout-review-dialog";
import { InputField, SelectField, TextAreaField } from "./form-fields";
import { roomTypeAvailability } from "@/app/lib/business-block-repository";
import type { BusinessBlock, TravelAgent } from "../../reservation/types";
import { getTravelAgentApiErrorMessage, getTravelAgents } from "@/app/lib/travel-agent-api";
import type { RoomTypeRecord } from "../../rooms-rates/types";
import { getMealAllocations } from "@/app/lib/property-api";
import type { MealAllocation } from "../../settings/property/property-types";

import { sameRoomType } from "@/app/lib/room-type-identity";
import { getApiErrorMessage } from "@/app/lib/api";
import { createStayExtensionDraft, type PendingStayExtension } from "@/app/lib/financial-documents-api";
import type { ReservationSaveResult as SaveResult } from "../use-reservation-actions";
import { reservationRoomOptions, roomCheckInError } from "../room-readiness";
import { RoomReadinessNotice } from "./room-readiness-notice";
import { getRoomCatalog } from "@/app/lib/rooms-api";
import { useVisibleAutoRefresh } from "@/app/lib/use-visible-auto-refresh";

type ReservationEditorProps = {
  propertyId: string;
  booking: Reservation | null;
  initialForm?: ReservationForm | null;
  reservations: Reservation[];
  roomList: Room[];
  onRoomsChanged: (rooms: Room[]) => void;
  roomTypes: RoomTypeRecord[];
  businessBlocks: BusinessBlock[];
  ratePlans: RatePlan[];
  setRatePlans: React.Dispatch<React.SetStateAction<RatePlan[]>>;
  homeCurrency: string;
  defaultDate: string;
  onClose: () => void;
  onSave: (form: ReservationForm) => Promise<SaveResult>;
  onDelete: (bookingId: string) => Promise<void>;
  setToast: (message: string) => void;
};

export function ReservationEditor(props: ReservationEditorProps) {
  const frontDesk = usePropertyAccess().role === "front_desk";
  const { propertyId, booking, initialForm, reservations, roomList, onRoomsChanged, roomTypes, businessBlocks, ratePlans, setRatePlans, homeCurrency, defaultDate, onClose, onSave, onDelete, setToast } = props;
  const [travelAgents, setTravelAgents] = useState<TravelAgent[]>([]);
  const [travelAgentsLoading, setTravelAgentsLoading] = useState(true);
  const [travelAgentsError, setTravelAgentsError] = useState("");
  const [form, setForm] = useState(() => {
    const form = initialForm ? structuredClone(initialForm) : bookingToForm(booking, defaultDate, propertyId, ratePlans, homeCurrency, roomTypes);
    form.roomLines = form.roomLines.map((line) => ({ ...line, roomType: roomTypes.find((type) => sameRoomType(type.id, type.name, line.roomTypeId, line.roomType))?.name ?? line.roomType }));
    return form.isDayRoom ? { ...form, nights: 0, checkOut: form.checkIn } : form;
  });
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const submitLock = useRef(false);
  const [error, setError] = useState("");
  const [extension, setExtension] = useState<PendingStayExtension>();
  const [extensionInvoice, setExtensionInvoice] = useState("");
  const [creatingExtension, setCreatingExtension] = useState(false);
  const extensionLock = useRef(false);
  const [roomStatusError, setRoomStatusError] = useState("");
  const roomRefreshPaused = useRef(false);
  roomRefreshPaused.current = saving || creatingExtension;
  const refreshRoomStatus = useCallback(async (_quiet: boolean, signal: AbortSignal) => {
    try {
      const catalog = await getRoomCatalog(propertyId, signal);
      if (signal.aborted || submitLock.current || extensionLock.current) return false;
      onRoomsChanged(catalog.rooms);
      setRoomStatusError("");
      return true;
    } catch {
      if (!signal.aborted) setRoomStatusError("Room status could not be refreshed. Showing the last loaded status; check-in will be checked again when you save.");
      return false;
    }
  }, [propertyId, onRoomsChanged]);
  useVisibleAutoRefresh(refreshRoomStatus, { intervalMs: 30_000, paused: roomRefreshPaused });
  const extensionNotice = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (extension || extensionInvoice) extensionNotice.current?.scrollIntoView({ block: "nearest" });
  }, [extension, extensionInvoice]);
  const [checkoutForm, setCheckoutForm] = useState<ReservationForm | null>(null);
  const [rateDialogOpen, setRateDialogOpen] = useState(false);
  const [editingLineId, setEditingLineId] = useState(form.roomLines[0]?.id ?? "");
  const [quoteEnabled, setQuoteEnabled] = useState(!booking && !initialForm?.businessBlockId);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const selectedPlan = ratePlans.find((plan) => plan.id === form.ratePlanId);
  const quotedRoomLines = useMemo(() => form.roomLines.map((line) =>
    `${line.id}:${line.roomTypeId}:${line.adults}:${line.children}`
  ).sort().join("|"), [form.roomLines]);

  useEffect(() => {
    let cancelled = false;
    setTravelAgentsLoading(true);
    setTravelAgentsError("");
    void getTravelAgents(propertyId).then((records) => {
      if (!cancelled) setTravelAgents(records);
    }).catch((loadError) => {
      if (!cancelled) setTravelAgentsError(getTravelAgentApiErrorMessage(loadError));
    }).finally(() => {
      if (!cancelled) setTravelAgentsLoading(false);
    });
    return () => { cancelled = true; };
  }, [propertyId]);

  function planRateFor(plan: RatePlan, roomTypeId: string) {
    return getPlanRate(plan, roomTypeId);
  }

  useEffect(() => {
    if (!quoteEnabled || !selectedPlan || !quotedRoomLines || !form.checkIn || !form.checkOut) return;
    let cancelled = false;
    setQuoteLoading(true);
    setQuoteError("");
    const requestedLines = form.roomLines.filter((line) => line.roomTypeId);
    void Promise.all(requestedLines.map(async (line) => ({ lineId: line.id, quote: await getRateQuote({
      propertyId,
      ratePlanId: selectedPlan.id,
      roomTypeId: line.roomTypeId,
      checkIn: form.checkIn,
      checkOut: form.checkOut,
      dayRoom: form.isDayRoom,
      adults: line.adults,
      children: line.children
    }) }))).then((results) => {
      if (cancelled) return;
      const byLine = new Map(results.map((result) => [result.lineId, result.quote]));
      setForm((current) => ({
        ...current,
        roomLines: current.roomLines.map((line) => {
          const quote = byLine.get(line.id);
          if (!quote) return line;
          const hasCustomOverride = !line.isFoc && line.effectiveNightlyRate !== line.originalNightlyRate;
          return {
            ...line,
            originalNightlyRate: quote.averageNightlyRate,
            effectiveNightlyRate: line.isFoc ? 0 : hasCustomOverride ? line.effectiveNightlyRate : quote.averageNightlyRate
          };
        })
      }));
    }).catch((quoteFailure) => {
      if (!cancelled) setQuoteError(getRatesApiErrorMessage(quoteFailure));
    }).finally(() => {
      if (!cancelled) setQuoteLoading(false);
    });
    return () => { cancelled = true; };
  }, [form.checkIn, form.checkOut, form.isDayRoom, propertyId, quoteEnabled, quotedRoomLines, selectedPlan]);

  function update<K extends keyof ReservationForm>(key: K, value: ReservationForm[K]) {
    if (["checkIn", "checkOut", "nights", "isDayRoom"].includes(String(key))) setQuoteEnabled(true);
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (key === "bookingSource" && value === "Direct") {
        next.bookingReference = ""; next.tourNumber = ""; next.groupName = "";
      }
      if (key === "bookingSource" && value !== "Travel Agent") {
        next.travelAgentId = ""; next.travelAgentName = ""; next.travelAgentCommission = 0;
      }
      if (key === "status") next.checkInNow = value === "Checked-in";
      if (key === "checkIn" || key === "nights" || key === "isDayRoom") {
        next.nights = next.isDayRoom ? 0 : Math.max(Number(next.nights), 1);
        next.checkOut = next.isDayRoom ? next.checkIn : addDays(next.checkIn, Math.max(Number(next.nights), 1));
      }
      if (key === "checkOut" && !next.isDayRoom) next.nights = Math.max(daysBetween(next.checkIn, String(value)), 1);
      if (key === "email" && !isValidEmail(String(value))) next.sendEmail = false;
      if (["checkIn", "checkOut", "nights", "isDayRoom"].includes(String(key)) && selectedPlan) {
        next.roomLines = next.roomLines.map((line) => {
          const rate = rateForGuests(planRateFor(selectedPlan, line.roomTypeId), roomTypes.find((type) => type.id === line.roomTypeId), line.adults, line.children);
          const hasCustomOverride = !line.isFoc && line.effectiveNightlyRate !== line.originalNightlyRate;
          return {
            ...line,
            originalNightlyRate: rate,
            effectiveNightlyRate: line.isFoc ? 0 : hasCustomOverride ? line.effectiveNightlyRate : rate
          };
        });
      }
      return next;
    });
  }

  function selectRatePlan(planId: string) {
    const plan = ratePlans.find((item) => item.id === planId);
    if (!plan) return;
    setQuoteEnabled(true);
    applyRatePlan(plan);
  }

  function applyRatePlan(plan: RatePlan) {
    setForm((current) => ({
      ...current, ratePlanId: plan.id, currency: plan.currency, mealPlan: plan.mealPlan,
      refundable: plan.refundable, cancellationPolicy: plan.cancellationPolicy,
      roomLines: current.roomLines.map((line) => {
        const rate = rateForGuests(planRateFor(plan, line.roomTypeId), roomTypes.find((type) => type.id === line.roomTypeId), line.adults, line.children);
        return { ...line, ratePlanId: plan.id, ratePlanName: plan.name, mealPlan: plan.mealPlan, currency: plan.currency,
          originalNightlyRate: rate, effectiveNightlyRate: line.isFoc ? 0 : rate };
      })
    }));
  }

  function updateRoomLine(id: string, patch: Partial<ReservationRoomDraft>) {
    const occupancyChanged = Object.prototype.hasOwnProperty.call(patch, "adults") || Object.prototype.hasOwnProperty.call(patch, "children");
    if (occupancyChanged) setQuoteEnabled(true);
    setForm((current) => ({
      ...current,
      roomLines: current.roomLines.map((line) => {
        if (line.id !== id) return line;
        const next = { ...line, ...patch };
        if (!occupancyChanged) return next;
        const type = roomTypes.find((item) => item.id === next.roomTypeId);
        const baseRate = selectedPlan ? planRateFor(selectedPlan, next.roomTypeId) : type?.baseRate ?? next.originalNightlyRate;
        const rate = rateForGuests(baseRate, type, next.adults, next.children);
        return { ...next, originalNightlyRate: rate, effectiveNightlyRate: next.isFoc ? 0 : rate };
      })
    }));
  }

  function roomOptions(line: ReservationRoomDraft) {
    return reservationRoomOptions({ line, form, booking, roomList, reservations });
  }

  function preservesRemovedRoomType(roomTypeName: string) {
    if (!booking || form.checkIn !== booking.checkIn || (form.isDayRoom ? form.checkIn : form.checkOut) !== booking.checkOut) return false;
    const currentLines = form.roomLines.filter((line) => line.roomType === roomTypeName);
    const savedLines = booking.reservationRooms?.filter((line) => line.roomType === roomTypeName) ?? [];
    return currentLines.length === savedLines.length && currentLines.every((line) =>
      savedLines.some((savedLine) => savedLine.id === line.id)
    );
  }

  function selectTravelAgent(agentId: string) {
    const agent = travelAgents.find((item) => item.id === agentId);
    setForm((current) => ({
      ...current,
      travelAgentId: agent?.id ?? "",
      travelAgentName: agent?.name ?? "",
      travelAgentCommission: agent?.commission ?? 0
    }));
  }

  function changeRoomType(line: ReservationRoomDraft, typeName: string) {
    const type = roomTypes.find((item) => item.name === typeName) ?? roomTypes[0];
    if (!type) return;
    const plan = selectedPlan ?? ratePlans[0];
    setQuoteEnabled(true);
    const adults = Math.min(Math.max(line.adults, 1), type.maxAdults);
    const children = Math.min(Math.max(line.children, 0), type.maxChildren);
    const baseRate = plan ? planRateFor(plan, type.id) : type.baseRate;
    const rate = rateForGuests(baseRate, type, adults, children);
    updateRoomLine(line.id, { roomTypeId: type.id, roomType: type.name, roomId: "", roomNumber: "",
      adults, children, originalNightlyRate: rate, effectiveNightlyRate: line.isFoc ? 0 : rate });
  }

  function addRoomLine() {
    const type = roomTypes[0];
    if (!type) { setError("Create an active room type before adding reservation rooms."); return; }
    const plan = selectedPlan ?? ratePlans[0];
    setQuoteEnabled(true);
    const adults = Math.min(Math.max(type.includedAdults, 1), type.maxAdults);
    const children = Math.min(Math.max(type.includedChildren, 0), type.maxChildren);
    const baseRate = plan ? planRateFor(plan, type.id) : type.baseRate;
    const rate = rateForGuests(baseRate, type, adults, children);
    const line: ReservationRoomDraft = { id: createUuid(), roomTypeId: type.id, roomType: type.name, roomId: "", roomNumber: "",
      occupancy: "Double", bedType: "Bed Type", adults, children, ratePlanId: plan?.id ?? "", ratePlanName: plan?.name ?? "",
      mealPlan: plan?.mealPlan ?? form.mealPlan, currency: plan?.currency ?? form.currency, originalNightlyRate: rate, effectiveNightlyRate: rate,
      isFoc: false, focReason: "", requiresManagerApproval: false };
    update("roomLines", [...form.roomLines, line]); setEditingLineId(line.id);
  }

  function removeRoomLine(id: string) {
    if (form.roomLines.length === 1) { setError("A reservation must contain at least one room."); return; }
    if (!window.confirm("Remove this room from the reservation?")) return;
    update("roomLines", form.roomLines.filter((line) => line.id !== id));
  }

  function toggleFoc(line: ReservationRoomDraft, checked: boolean) {
    if (checked && !window.confirm("Mark the accommodation charge as zero? Meals, minibar, laundry and other extras remain chargeable. A reason is required and manager approval will be recorded.")) return;
    updateRoomLine(line.id, checked
      ? { isFoc: true, originalNightlyRate: line.effectiveNightlyRate, effectiveNightlyRate: 0, focSelectedBy: "ASIRI PERERA", focSelectedAt: new Date().toISOString(), requiresManagerApproval: true }
      : { isFoc: false, effectiveNightlyRate: line.originalNightlyRate, focReason: "", focSelectedBy: undefined, focSelectedAt: undefined, requiresManagerApproval: false });
  }

  function validate() {
    if (quoteLoading) return "Wait for the Cloud rate quote to finish loading.";
    if (quoteError) return quoteError;
    if (!booking && selectedPlan?.mealPlan !== "Room Only" && !selectedPlan?.mealAllocationId) return "Link this rate plan to a Meal Allocation before creating the reservation.";
    if (!form.guest.trim()) return "Guest name is required.";
    if (form.bookingSource !== "Direct" && !form.bookingReference.trim()) return "Booking reference is required for external booking sources.";
    if (form.bookingSource === "Travel Agent" && !form.travelAgentId) return "Select a travel agent for this reservation.";
    if (form.bookingSource === "Travel Agent" && travelAgentsLoading) return "Wait for the travel-agent list to finish loading.";
    if (form.bookingSource === "Travel Agent" && travelAgentsError) return travelAgentsError;
    if (form.bookingSource === "Travel Agent" && !travelAgents.some((agent) => agent.id === form.travelAgentId) && form.travelAgentId !== booking?.travelAgentId) return "The selected travel agent no longer exists.";
    if (!form.isDayRoom && form.checkOut <= form.checkIn) return "Check-out must be after check-in.";
    if (!form.roomLines.length) return "Add at least one room.";
    for (const line of form.roomLines) {
      const type = roomTypes.find((item) => item.id === line.roomTypeId || item.name === line.roomType);
      if (!Number.isInteger(line.adults) || line.adults < 1) return `${line.roomType} must have at least one adult.`;
      if (!Number.isInteger(line.children) || line.children < 0) return `${line.roomType} children must be zero or more.`;
      if (type && line.adults > type.maxAdults) return `${type.name} allows at most ${type.maxAdults} adult(s).`;
      if (type && line.children > type.maxChildren) return `${type.name} allows at most ${type.maxChildren} child(ren).`;
    }
    const assignedRoomNumbers = form.roomLines.map((line) => line.roomNumber).filter(Boolean);
    if (new Set(assignedRoomNumbers).size !== assignedRoomNumbers.length) return "The same physical room cannot be assigned twice.";
    if (!form.businessBlockId) {
      const dates = stayDates(form.checkIn, form.isDayRoom ? addDays(form.checkIn, 1) : form.checkOut);
      const counts = form.roomLines.reduce<Record<string, number>>((result, line) => ({ ...result, [line.roomType]: (result[line.roomType] || 0) + 1 }), {});
      for (const [roomTypeName, requested] of Object.entries(counts)) {
        const configuredType = roomTypes.find((type) => type.name === roomTypeName);
        if (!configuredType) {
          if (preservesRemovedRoomType(roomTypeName)) continue;
          return `${roomTypeName} is no longer configured. Select an active room type before changing this reservation's stay or rooms.`;
        }
        const capacity = configuredType.rooms.length;
        for (const date of dates) {
          const available = roomTypeAvailability(roomTypeName, date, capacity, reservations.filter((item) => item.id !== booking?.id), businessBlocks, undefined, configuredType.id);
          if (requested > available) return `${roomTypeName} has only ${available} sellable room(s) remaining on ${date} after active Business Block holds.`;
        }
      }
    }
    for (const line of form.roomLines) {
      const physicalRoomRequired = form.checkInNow || form.status === "Checked-in";
      if (!line.roomNumber) {
        if (physicalRoomRequired) return `Assign an available, clean room before checking in ${line.roomType}.`;
        if (line.isFoc && !line.focReason.trim()) return `Enter a complimentary reason for ${line.roomType}.`;
        continue;
      }
      const room = roomList.find((item) => item.code === line.roomNumber);
      const savedOnExisting = Boolean(booking && (booking.reservationRooms?.some((item) => item.roomNumber === line.roomNumber) || booking.room === line.roomNumber));
      if (!room) {
        if (savedOnExisting) continue;
        return `Room ${line.roomNumber} is no longer configured. Select a current physical room.`;
      }
      if (!savedOnExisting && (room.status === "Out of Order" || room.status === "Maintenance")) return `Room ${line.roomNumber} is not operationally available.`;
      if (physicalRoomRequired) {
        const readinessError = roomCheckInError(room, booking);
        if (readinessError) return readinessError;
      }
      if (line.isFoc && !line.focReason.trim()) return `Enter a complimentary reason for room ${line.roomNumber}.`;
      if (roomHasOverlap(reservations, line.roomNumber, form.checkIn, form.isDayRoom ? addDays(form.checkIn, 1) : form.checkOut, booking?.id)) return `Room ${line.roomNumber} overlaps another active reservation.`;
    }
    if (form.sendEmail && !isValidEmail(form.email)) return "Enter a valid guest email before sending confirmation.";
    return "";
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current || extensionLock.current) return;
    if (frontDesk && (quoteLoading || quoteError)) { setError(quoteError || "Wait for the rate quote before saving."); return; }
    const validationError = validate();
    if (validationError) { setError(validationError); return; }
    if (booking?.status === "Checked-in" && form.status === "Checked-out") {
      setError(""); setCheckoutForm(structuredClone(form)); return;
    }
    await performSave(form);
  }

  async function performSave(value: ReservationForm): Promise<SaveResult> {
    if (submitLock.current) return { ok: false, error: "A save is already in progress." };
    submitLock.current = true;
    setSaving(true); setError("");
    try {
      const result = await onSave(value);
      if (!result.ok) setError(result.error);
      else {
        setExtension(result.reservation.pendingStayExtension);
        setExtensionInvoice("");
      }
      return result;
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
  }

  async function createExtensionInvoice() {
    if (!extension || extensionLock.current || submitLock.current) return;
    extensionLock.current = true;
    setCreatingExtension(true);
    setError("");
    try {
      const invoice = await createStayExtensionDraft(propertyId, extension);
      setExtensionInvoice(invoice.invoice_no);
      setExtension(undefined);
    } catch (failure) {
      setError(getApiErrorMessage(failure, "Could not create the stay extension draft."));
    } finally {
      extensionLock.current = false;
      setCreatingExtension(false);
    }
  }

  const total = useMemo(() => form.roomLines.reduce((sum, line) => sum + line.effectiveNightlyRate * (form.isDayRoom ? 1 : Math.max(form.nights, 1)), 0), [form]);

  return (
    <div className="reservation-editor fixed inset-0 z-50 bg-black/45">
      {checkoutForm && booking ? <CheckoutReviewDialog propertyId={propertyId} reservationId={booking.id} setToast={setToast} onClose={() => setCheckoutForm(null)} onConfirm={() => performSave(checkoutForm)} /> : null}
      <form onSubmit={submit} className={`ml-auto flex h-full w-full flex-col bg-white shadow-2xl transition-[max-width,border-radius] ${expanded ? "max-w-none rounded-none" : "max-w-[1380px] sm:rounded-l-2xl"}`}>
        <header className="flex items-center justify-between border-b border-line px-6 py-4 max-sm:px-4 max-sm:py-2.5">
          <div className="flex items-center gap-8"><h2 className="text-xl font-semibold">Reservation</h2></div>
          <div className="flex gap-4 max-sm:[&>button:first-child]:hidden"><IconButton label={expanded ? "Restore reservation panel" : "Expand reservation panel"} onClick={() => setExpanded((value) => !value)}>{expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</IconButton>

            <IconButton label="Close" onClick={onClose}><X className="h-5 w-5" /></IconButton></div>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-4 max-sm:px-3 max-sm:py-3">
          {form.businessBlockId ? <div className="mb-3 rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800">Linked Business Block reservation. Saving updates pickup and remaining counts automatically.</div> : null}
          {error ? <div role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
          {(extension || extensionInvoice) && (
            <div ref={extensionNotice} role="status" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
              <p className="font-semibold">
                {extension
                  ? `Stay extended by ${extension.nights} ${extension.nights === 1 ? "night" : "nights"}. ${new Intl.NumberFormat("en-US", { style: "currency", currency: extension.currency, currencyDisplay: "code" }).format(extension.amount)} to invoice.`
                  : `Invoice ${extensionInvoice} is ready in Financials for review.`}
              </p>
              {extension && (
                <button type="button" disabled={saving || creatingExtension} onClick={() => void createExtensionInvoice()}
                  className="rounded-md bg-emerald-700 px-3 py-2 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
                  {creatingExtension ? "Creating…" : "Create Draft Invoice"}
                </button>
              )}
            </div>
          )}
          <section className="rounded-md bg-slate-50 p-3"><div className="grid gap-3 lg:grid-cols-4">
            <SelectField
              label="Booking Source"
              value={form.bookingSource}
              onChange={(value) => update("bookingSource", value)}
              options={[
                "Direct",
                "Travel Agent",
                ...(!["Direct", "Travel Agent"].includes(form.bookingSource) ? [form.bookingSource] : [])
              ]}
            />
            {form.bookingSource === "Travel Agent" ? (
              <SelectField
                label="Travel Agent *"
                value={form.travelAgentId}
                onChange={selectTravelAgent}
                options={[
                  { value: "", label: travelAgentsLoading ? "Loading travel agents..." : "Select travel agent" },
                  ...(!travelAgents.some((agent) => agent.id === form.travelAgentId) && form.travelAgentId
                    ? [{ value: form.travelAgentId, label: `${form.travelAgentName || "Archived agent"} (historical)` }]
                    : []),
                  ...travelAgents
                    .filter((agent) => agent.status === "Active" || agent.id === form.travelAgentId)
                    .map((agent) => ({ value: agent.id, label: `${agent.name} (${agent.code}) · ${agent.commission}%` }))
                ]}
              />
            ) : null}
            {form.bookingSource === "Travel Agent" && travelAgentsError ? <p className="self-end pb-3 text-xs text-red-600">{travelAgentsError}</p> : null}
            <InputField label={`Booking Ref.${form.bookingSource === "Direct" ? "" : " *"}`} value={form.bookingReference} onChange={(value) => update("bookingReference", value)} placeholder={form.bookingSource === "Direct" ? "Not required for direct bookings" : "Required external reference"} disabled={form.bookingSource === "Direct"} />
            <InputField label="Tour No" value={form.tourNumber} onChange={(value) => update("tourNumber", value)} placeholder="Tour No" disabled={form.bookingSource === "Direct"} />
            <InputField label="Group Name" value={form.groupName} onChange={(value) => update("groupName", value)} placeholder="Group Name" disabled={form.bookingSource === "Direct"} />
            <SelectField label="Status" value={form.status} onChange={(value) => update("status", value as ReservationStatus)} options={["Confirmed", "Tentative", "Checked-in", "Checked-out", "Cancelled", "No Show", "Blocked"]} />
            <div className="grid gap-1"><label className="text-sm font-semibold">Check-in</label><div className="flex items-center gap-2"><input value={form.checkIn} onChange={(e) => update("checkIn", e.target.value)} type="date" className="focus-ring h-11 min-w-0 flex-1 rounded-md border border-line bg-white px-3 text-sm" /><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.isDayRoom} onChange={(e) => update("isDayRoom", e.target.checked)} />Day room</label></div></div>
            <InputField label="Nights" value={String(form.isDayRoom ? 0 : form.nights)} onChange={(value) => update("nights", Number(value))} type="number" disabled={form.isDayRoom} />
            <InputField label="Check-out" value={form.checkOut} onChange={(value) => update("checkOut", value)} type="date" disabled={form.isDayRoom} />
          </div>{form.bookingSource === "Travel Agent" && form.travelAgentId ? <p className="mt-2 text-xs text-slate-500">Performance will be credited to {form.travelAgentName}. Commission saved for this reservation: {form.travelAgentCommission}%.</p> : null}</section>

          <section className="mt-4 rounded-md bg-slate-50 p-3">
            <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr_1.2fr]"><div className="flex gap-2 max-sm:[&>label]:flex-1"><SelectField label="Rate Plan" value={form.ratePlanId} onChange={selectRatePlan} options={ratePlans.filter((p) => (p.active && form.checkIn >= p.validFrom && (form.isDayRoom ? form.checkIn : addDays(form.checkOut, -1)) <= p.validTo) || p.id === form.ratePlanId).map((p) => ({ value: p.id, label: p.name }))} />{!frontDesk && <button type="button" aria-label="Create rate plan" className="mt-7 grid h-11 w-11 place-items-center rounded-md border border-line bg-white" onClick={() => setRateDialogOpen(true)}><Plus className="h-4 w-4" /></button>}</div>
              <SelectField disabled label="Currency" value={form.currency} onChange={(value) => update("currency", value)} options={[form.currency]} />
              <SelectField disabled label="Meal Plan" value={form.mealPlan} onChange={(value) => update("mealPlan", value)} options={[form.mealPlan]} /></div>
            <p className="mt-2 text-xs text-slate-500">Currency, meal plan, cancellation terms and room prices come from the selected rate plan.</p>
            {selectedPlan?.mealAllocation ? <p className="mt-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">Included meal allocation: <b>{selectedPlan.mealAllocation.name}</b>. Adult per night: {formatAllocation(selectedPlan.mealAllocation.adultAmounts, selectedPlan.currency)}. Child per night: {formatAllocation(selectedPlan.mealAllocation.childAmounts, selectedPlan.currency)}. This is already included in the nightly room rate.</p> : selectedPlan && selectedPlan.mealPlan !== "Room Only" ? <p className="mt-2 text-xs text-amber-700">This meal-inclusive plan must be linked to a Meal Allocation before it can be used for a new reservation.</p> : null}
            {quoteLoading ? <p className="mt-2 text-xs text-blue-600">Loading the nightly quote from Cloud...</p> : null}
            {quoteError ? <p role="alert" className="mt-2 text-xs text-rose-600">{quoteError}</p> : null}
            <div className="mt-4">
              {roomStatusError ? <p role="status" className="mb-3 text-sm text-amber-700">{roomStatusError}</p> : null}
              <RoomReadinessNotice rooms={roomList.filter(room => form.roomLines.some(line => sameRoomType(room.roomTypeId, room.type, line.roomTypeId, line.roomType)))} />
            </div>
            <div className="overflow-x-auto"><table className="phone-stack w-full text-sm sm:min-w-[1120px]"><thead><tr className="text-left text-slate-500">{["Room Type", "Room No", "Occupancy", "Bed", "Adult", "Child", "Rate", "Complimentary (FOC)", "Edit", ""].map((head, index) => <th key={`${head}-${index}`} className="px-2 py-2">{head}</th>)}</tr></thead>
              <tbody>{form.roomLines.map((line) => { const editable = editingLineId === line.id; const options = roomOptions(line); const archivedType = !roomTypes.some((type) => type.name === line.roomType); const archivedRoom = Boolean(line.roomNumber && !options.some(({ room }) => room.code === line.roomNumber)); return <tr key={line.id} className="sm:border-t sm:border-line">
                <td data-label="Room Type" data-wide className="px-2 py-2"><select disabled={!editable} value={line.roomType} onChange={(e) => changeRoomType(line, e.target.value)} className="h-10 w-full rounded-md border border-line bg-white px-2 disabled:bg-slate-100">{archivedType ? <option value={line.roomType}>{line.roomType} (archived)</option> : null}{roomTypes.filter((type) => type.active || type.name === line.roomType).map((type) => <option key={type.id} value={type.name}>{type.name}{type.active ? "" : " (disabled)"}</option>)}</select></td>
                <td data-label="Room No" data-wide className="px-2 py-2">
                  <select aria-label={`Room number for ${line.roomType}`} disabled={!editable} value={line.roomNumber} onChange={(e) => { const room = roomList.find((item) => item.code === e.target.value); updateRoomLine(line.id, { roomNumber: e.target.value, roomId: room?.id ?? "" }); }} className="h-10 w-full min-w-56 max-w-sm rounded-md border border-line bg-white px-2 disabled:bg-slate-100">
                    <option value="">Select</option>
                    {archivedRoom ? <option value={line.roomNumber}>{line.roomNumber} — archived assignment</option> : null}
                    {options.map(({ room, unavailableReason, label }) => <option key={room.id} value={room.code} disabled={Boolean(unavailableReason)}>{label}</option>)}
                  </select>

                </td>
                <td data-label="Occupancy" className="px-2 py-2"><select disabled={!editable} value={line.occupancy} onChange={(e) => updateRoomLine(line.id, { occupancy: e.target.value })} className="h-10 rounded-md border border-line bg-white px-2 disabled:bg-slate-100">{["Single", "Double", "Triple", "Family"].map((v) => <option key={v}>{v}</option>)}</select></td>
                <td data-label="Bed" className="px-2 py-2"><select disabled={!editable} value={line.bedType} onChange={(e) => updateRoomLine(line.id, { bedType: e.target.value })} className="h-10 rounded-md border border-line bg-white px-2 disabled:bg-slate-100">{["Bed Type", "King Bed", "Twin Bed", "Queen Bed"].map((v) => <option key={v}>{v}</option>)}</select></td>
                <td data-label="Adult" className="px-2 py-2"><input disabled={!editable} type="number" min="1" max={roomTypes.find((type) => type.id === line.roomTypeId)?.maxAdults} value={line.adults} onChange={(e) => updateRoomLine(line.id, { adults: Number(e.target.value) })} className="h-10 w-16 rounded-md border border-line px-2 disabled:bg-slate-100" /></td>
                <td data-label="Child" className="px-2 py-2"><input disabled={!editable} type="number" min="0" max={roomTypes.find((type) => type.id === line.roomTypeId)?.maxChildren} value={line.children} onChange={(e) => updateRoomLine(line.id, { children: Number(e.target.value) })} className="h-10 w-16 rounded-md border border-line px-2 disabled:bg-slate-100" /></td>
                <td data-label="Rate" className="px-2 py-2 max-sm:self-start"><input disabled={frontDesk || !editable || line.isFoc} type="number" min="0" value={line.effectiveNightlyRate} onChange={(e) => updateRoomLine(line.id, { effectiveNightlyRate: Number(e.target.value) })} className="h-10 w-28 rounded-md border border-yellow-400 px-2 disabled:bg-slate-100" />{guestSupplement(roomTypes.find((type) => type.id === line.roomTypeId), line.adults, line.children) > 0 ? <span className="block text-[10px] text-blue-600">Includes {form.currency} {guestSupplement(roomTypes.find((type) => type.id === line.roomTypeId), line.adults, line.children).toFixed(2)} extra guest / night</span> : null}{!line.isFoc && line.effectiveNightlyRate !== line.originalNightlyRate ? <span className="block text-[10px] text-amber-600">Custom override</span> : null}</td>
                <td data-label="Complimentary (FOC)" className="px-2 py-2 max-sm:self-start"><input aria-label="Complimentary (FOC)" disabled={frontDesk} type="checkbox" checked={line.isFoc} onChange={(e) => toggleFoc(line, e.target.checked)} /></td>
                <td className="px-2 py-2"><button type="button" className="max-sm:flex max-sm:h-10 max-sm:w-full max-sm:items-center max-sm:justify-center max-sm:gap-2 max-sm:rounded-md max-sm:border max-sm:border-line max-sm:font-semibold" onClick={() => setEditingLineId(editable ? "" : line.id)}><Pencil className="h-4 w-4" /><span className="sm:hidden">{editable ? "Done" : "Edit"}</span></button></td>
                <td className="px-2 py-2"><button type="button" className="text-red-500 max-sm:flex max-sm:h-10 max-sm:w-full max-sm:items-center max-sm:justify-center max-sm:gap-2 max-sm:rounded-md max-sm:border max-sm:border-line max-sm:font-semibold" onClick={() => removeRoomLine(line.id)}><Trash2 className="h-4 w-4" /><span className="sm:hidden">Remove</span></button></td>
                {line.isFoc ? <td data-wide className="px-2 py-2" colSpan={10}><input disabled={frontDesk} value={line.focReason} onChange={(e) => updateRoomLine(line.id, { focReason: e.target.value })} placeholder="Complimentary reason (required)" className="h-10 w-full rounded-md border border-amber-300 bg-amber-50 px-3" /><p className="mt-1 text-xs text-amber-700">Effective rate is zero; original rate {line.originalNightlyRate.toFixed(2)} is retained. Manager approval is recorded but not enforced in this demo.</p></td> : null}
              </tr>; })}</tbody></table></div>
            <div className="mt-3 flex items-center justify-between"><button type="button" onClick={addRoomLine} className="rounded-md border border-line bg-white px-4 py-2 text-sm font-semibold">Add Room</button><strong>Total: {form.currency} {total.toFixed(2)}</strong></div>
          </section>

          <section className="mt-4 rounded-md bg-slate-50 p-3"><div className="grid gap-3 lg:grid-cols-[0.6fr_1.8fr]"><SelectField label="Title" value={form.title} onChange={(value) => update("title", value)} options={["Select", "Mr", "Mrs", "Ms", "Dr"]} /><InputField label="Guest Name *" value={form.guest} onChange={(value) => update("guest", value)} placeholder="Enter guest name" /></div><div className="mt-3 grid gap-3 lg:grid-cols-3"><InputField label="Mobile" value={form.phone} onChange={(value) => update("phone", value)} placeholder="Mobile" /><InputField label="Email" value={form.email} onChange={(value) => update("email", value)} placeholder="Enter guest email" /><SelectField label="Country" value={form.country} onChange={(value) => update("country", value)} options={["Select Country", "Sri Lanka", "India", "Bangladesh", "United Kingdom", "Australia"]} /></div></section>
          <div className="mt-4 grid gap-5 xl:grid-cols-3">
            <TextAreaField label="Reservation Remarks" value={form.reservationRemarks} onChange={(value) => update("reservationRemarks", value)} placeholder="General notes about this reservation" />
            <TextAreaField label="Guest Remarks" value={form.guestRemarks} onChange={(value) => update("guestRemarks", value)} placeholder="Visible to the guest and included in confirmation email" />
            <TextAreaField label="Internal Remarks (staff only)" value={form.internalRemarks} onChange={(value) => update("internalRemarks", value)} placeholder="Never included in guest email" />
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-4 max-sm:gap-x-3 max-sm:gap-y-2 max-sm:px-4 max-sm:py-3"><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.checkInNow} onChange={(e) => update("checkInNow", e.target.checked)} />Check in guest immediately</label><label className={`flex items-center gap-2 text-sm ${isValidEmail(form.email) ? "text-slate-600" : "text-slate-400"}`}><input type="checkbox" disabled={!isValidEmail(form.email)} checked={form.sendEmail} onChange={(e) => update("sendEmail", e.target.checked)} />Send confirmation email to guest</label><div className="flex gap-2 max-sm:w-full max-sm:[&>button:last-child]:flex-1">{booking && !frontDesk ? <button type="button" disabled={saving || creatingExtension} className="rounded-md border border-red-200 px-4 text-sm text-red-600 disabled:opacity-60" onClick={() => { if (window.confirm("Delete this reservation?")) void onDelete(booking.id); }}>Delete</button> : null}<button type="submit" disabled={saving || creatingExtension} className="reservation-primary-action h-12 rounded-md bg-ink px-8 text-sm font-semibold text-white disabled:opacity-60">{saving ? "Saving..." : booking ? "Update" : "Reserve"}</button></div></footer>
      </form>
      {rateDialogOpen && !frontDesk ? <RatePlanDialog propertyId={propertyId} homeCurrency={homeCurrency} defaultDate={defaultDate} roomTypes={roomTypes} onClose={() => setRateDialogOpen(false)} onCreate={(plan) => { setRatePlans((current) => [...current, plan]); if (plan.active) applyRatePlan(plan); setRateDialogOpen(false); }} /> : null}
    </div>
  );
}

function stayDates(start: string, end: string) { const dates: string[] = []; const date = parseDate(start); const last = parseDate(end); while (date < last) { dates.push(toISODate(date)); date.setDate(date.getDate() + 1); } return dates; }

function guestSupplement(type: RoomTypeRecord | undefined, adults: number, children: number) {
  if (!type) return 0;
  const extraAdults = Math.max(adults - type.includedAdults, 0);
  const extraChildren = Math.max(children - type.includedChildren, 0);
  return extraAdults * type.extraAdultRate + extraChildren * type.extraChildRate;
}

function rateForGuests(baseRate: number, type: RoomTypeRecord | undefined, adults: number, children: number) {
  return baseRate + guestSupplement(type, adults, children);
}

function formatAllocation(amounts: { breakfast: number; lunch: number; dinner: number }, currency: string) {
  const parts = Object.entries(amounts).filter(([, amount]) => Number(amount) > 0).map(([meal, amount]) => `${meal} ${currency} ${Number(amount).toFixed(2)}`);
  return parts.length ? parts.join(", ") : `${currency} 0.00`;
}

function RatePlanDialog({ propertyId, homeCurrency, defaultDate, roomTypes, onClose, onCreate }: { propertyId: string; homeCurrency: string; defaultDate: string; roomTypes: RoomTypeRecord[]; onClose: () => void; onCreate: (plan: RatePlan) => void }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [currency, setCurrency] = useState(homeCurrency);
  const [mealPlan, setMealPlan] = useState("Room Only");
  const [mealAllocationId, setMealAllocationId] = useState("");
  const [mealAllocations, setMealAllocations] = useState<MealAllocation[]>([]);
  const [roomTypeRates, setRoomTypeRates] = useState<Record<string, number>>({});
  const [refundable, setRefundable] = useState(true);
  const [active, setActive] = useState(true);
  const [policy, setPolicy] = useState("Free cancellation until 24 hours before check-in.");
  const [dialogError, setDialogError] = useState("");
  const [creating, setCreating] = useState(false);
  const [suggestionsLoading, setSuggestionsLoading] = useState(true);
  const matchingAllocations = mealAllocations.filter((allocation) => allocation.active && allocation.mealPlan === mealPlan && allocation.currency === currency);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      getMealAllocations(propertyId),
      getDefaultRateSuggestions(propertyId)
    ]).then(([records, suggestions]) => {
      if (cancelled) return;
      setMealAllocations(records);
      setRoomTypeRates(Object.fromEntries(
        suggestions.map((suggestion) => [suggestion.roomTypeId, suggestion.suggestedAmount])
      ));
    }).catch((loadError) => {
      if (!cancelled) setDialogError(getRatesApiErrorMessage(loadError));
    }).finally(() => {
      if (!cancelled) setSuggestionsLoading(false);
    });
    return () => { cancelled = true; };
  }, [propertyId]);

  async function create() {
    const activeRoomTypes = roomTypes.filter((type) => type.active);
    if (!name.trim() || !code.trim()) {
      setDialogError("Plan name and rate code are required.");
      return;
    }
    if (activeRoomTypes.some((type) => !Number.isFinite(roomTypeRates[type.id]) || roomTypeRates[type.id] < 0)) {
      setDialogError("Enter a non-negative price for every active room type.");
      return;
    }
    if (mealPlan !== "Room Only" && !mealAllocationId) {
      setDialogError("Select a matching meal allocation.");
      return;
    }
    setCreating(true);
    setDialogError("");
    try {
      const draft = createRatePlan(propertyId, {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      currency,
      mealPlan,
      mealAllocationId,
      mealAllocation: mealAllocations.find((allocation) => allocation.id === mealAllocationId),
      baseRate: roomTypeRates[activeRoomTypes[0]?.id] ?? 0,
      roomTypeRates: Object.fromEntries(activeRoomTypes.map((type) => [type.id, roomTypeRates[type.id]])),
      resident: false,
      validFrom: defaultDate,
      validTo: addDays(defaultDate, 365),
      sellMode: "Per Room",
      rateMode: "Manual",
      refundable,
      cancellationPolicy: policy,
      active,
      locked: false,
      isCustom: true
      });
      const saved = await createRatePlanRecord(propertyId, draft);
      onCreate(saved);
    } catch (createError) {
      setDialogError(getRatesApiErrorMessage(createError));
    } finally {
      setCreating(false);
    }
  }

  return <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4">
    <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
      <div className="flex justify-between"><h3 className="text-lg font-semibold">Create Rate Plan</h3><button type="button" onClick={onClose}><X className="h-5 w-5" /></button></div>
      <div className="mt-4 grid gap-3">
        {dialogError ? <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{dialogError}</div> : null}
        <InputField label="Plan name" value={name} onChange={setName} />
        <InputField label="Rate code" value={code} onChange={(value) => setCode(value.toUpperCase())} placeholder="Example: BAR-RO" />
        <SelectField label="Currency" value={currency} onChange={(value) => { setCurrency(value); setMealAllocationId(""); }} options={[homeCurrency, "USD", "EUR", "GBP"].filter((v, i, a) => a.indexOf(v) === i)} />
        <SelectField label="Meal plan" value={mealPlan} onChange={(value) => { setMealPlan(value); setMealAllocationId(""); }} options={["Room Only", "Bed & Breakfast", "Half Board", "Full Board", "All Inclusive"]} />
        {mealPlan !== "Room Only" ? <SelectField label="Meal allocation" value={mealAllocationId} onChange={setMealAllocationId} options={[{ value: "", label: "Select allocation" }, ...matchingAllocations.map((allocation) => ({ value: allocation.id, label: `${allocation.name} · ${allocation.validFrom} to ${allocation.validTo}` }))]} /> : null}
        <fieldset className="rounded-md border border-line p-3"><legend className="px-1 text-sm font-semibold">Room-type nightly prices</legend>
          <p className="mb-3 text-xs text-slate-500">{suggestionsLoading ? "Loading Default Room Rate suggestions..." : "Review the suggested price for every active room type before creating the plan."}</p>
          <div className="grid gap-2">{roomTypes.filter((type) => type.active).map((type) => <InputField key={type.id} label={type.name} type="number" value={String(roomTypeRates[type.id] ?? "")} onChange={(value) => setRoomTypeRates((current) => ({ ...current, [type.id]: Number(value) }))} />)}</div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={refundable} onChange={(event) => setRefundable(event.target.checked)} />Refundable</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />Active</label>
        <TextAreaField label="Cancellation policy" value={policy} onChange={setPolicy} />
      </div>
      <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={creating} className="rounded-md border border-line px-4 py-2 disabled:opacity-60" onClick={onClose}>Cancel</button><button type="button" disabled={creating || suggestionsLoading} className="rounded-md bg-ink px-4 py-2 text-white disabled:opacity-60" onClick={() => void create()}>{creating ? "Creating..." : "Create"}</button></div>
    </div>
  </div>;
}
