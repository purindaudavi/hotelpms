"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, Grid3X3, List, RefreshCw } from "lucide-react";
import { ViewModeSwitch } from "@/app/components/view-mode-switch";
import { usePropertyAccess } from "@/app/components/property-access-gate";
import { loadCurrentSessionUser } from "@/app/lib/current-user";
import { createEvent, deleteEvent, getEventApiErrorMessage, listEvents, listEventVenues, updateEvent } from "@/app/lib/event-api";
import { addEventDays, createEventLayouts, eventBounds, eventSegments, eventToday, eventWeekStart } from "@/app/lib/event-calendar";
import type { EventBooking, ReservationModuleProps } from "../types";
import { dateLabel, formatShortDate, weekdayLabel } from "../utils";
import { Field, IconButton, Modal, Panel, ReservationPageFrame, SelectInput, TextInput, ToolbarButton } from "../components/reservation-ui";

const hours = Array.from({ length: 24 }, (_, index) => index);
const primaryButton = "property-accent-bg inline-flex h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60";
const venueKey = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
const minuteLabel = (minutes: number) => String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");

export function EventBookingsPage({ propertyId, setToast }: ReservationModuleProps) {
  const { role } = usePropertyAccess();
  const canWrite = ["owner", "administrator", "front_desk"].includes(role || "");
  const [events, setEvents] = useState<EventBooking[]>([]);
  const [settings, setSettings] = useState<{ propertyId: string; timezone: string; venues: string[] } | null>(null);
  const [today, setToday] = useState(() => eventToday("Asia/Colombo"));
  const [weekStart, setWeekStart] = useState(() => eventWeekStart(today));
  const [venue, setVenue] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [form, setForm] = useState<{ event: EventBooking | null; date: string; hour: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [settingsReload, setSettingsReload] = useState(0);
  const ready = settings?.propertyId === propertyId;
  const currentWeek = eventWeekStart(today);
  const isCurrentWeek = weekStart === currentWeek;
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addEventDays(weekStart, index)), [weekStart]);
  const visibleEvents = useMemo(() => {
    const start = Date.parse(`${weekStart}T00:00:00.000Z`), end = Date.parse(`${addEventDays(weekStart, 7)}T00:00:00.000Z`);
    return events.filter(event => { const bounds = eventBounds(event); return bounds.start < end && bounds.end > start && (!venue || venueKey(event.venue) === venueKey(venue)); });
  }, [events, venue, weekStart]);

  useEffect(() => {
    let active = true;
    setLoading(true); setLoadError(""); setSettings(null); setEvents([]); setForm(null); setVenue("");
    listEventVenues(propertyId).then(result => {
      if (!active) return;
      const date = eventToday(result.timezone);
      setToday(date); setWeekStart(eventWeekStart(date)); setSettings({ ...result, propertyId });
    }).catch(error => { if (active) { setLoadError(getEventApiErrorMessage(error)); setLoading(false); } });
    return () => { active = false; };
  }, [propertyId, settingsReload]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    setLoading(true); setLoadError("");
    listEvents(propertyId, { dateFrom: weekStart, dateTo: addEventDays(weekStart, 6), venue })
      .then(result => { if (active) setEvents(result.events); })
      .catch(error => { if (active) { setEvents([]); setLoadError(getEventApiErrorMessage(error)); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [propertyId, ready, reload, venue, weekStart]);

  useEffect(() => {
    if (!settings) return;
    const tick = () => setToday(eventToday(settings.timezone));
    const timer = setInterval(tick, 60000);
    window.addEventListener("focus", tick);
    return () => { clearInterval(timer); window.removeEventListener("focus", tick); };
  }, [settings]);

  function refresh() {
    if (ready) {
      listEventVenues(propertyId).then(result => setSettings(current => current?.propertyId === propertyId ? { ...result, propertyId } : current)).catch(error => setLoadError(getEventApiErrorMessage(error)));
      setReload(value => value + 1);
    } else setSettingsReload(value => value + 1);
  }
  async function saveEvent(event: EventBooking) {
    const bounds = eventBounds(event);
    if (!Number.isFinite(bounds.start) || !Number.isFinite(bounds.end) || bounds.end <= bounds.start) return "Choose an end date and time after the start.";
    if ((event.endDate || event.date) < event.date || (event.endDate || event.date) > addEventDays(event.date, 1)) return "An event can end on its start date or the following day.";
    try {
      const saved = form?.event ? await updateEvent(propertyId, event) : await createEvent(propertyId, event);
      setSettings(current => current ? { ...current, venues: Array.from(new Set([...current.venues, saved.venue])).sort() } : current);
      setVenue(""); setWeekStart(eventWeekStart(saved.date)); setForm(null); setReload(value => value + 1);
      setToast(form?.event ? "Event updated" : "Event created");
      return null;
    } catch (error) { return getEventApiErrorMessage(error); }
  }
  async function removeEvent(event: EventBooking) {
    if (!window.confirm(`Delete “${event.title}”? Its activity history will be kept.`)) return;
    try {
      await deleteEvent(propertyId, event.id, event.version ?? 0);
      setForm(null); setReload(value => value + 1); setToast("Event deleted. Activity history retained.");
      return null;
    } catch (error) { return getEventApiErrorMessage(error); }
  }
  const openEvent = (event: EventBooking) => setForm({ event, date: event.date, hour: Number(event.start.slice(0, 2)) });

  return <ReservationPageFrame>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-semibold">Event bookings</h1><p className="mt-1 text-sm text-slate-500">Schedule your hotel venues · {settings?.timezone || "Loading hotel timezone…"}</p></div>
      <div className="flex flex-wrap items-end gap-3 max-sm:w-full">
        <Field label="Date range" className="max-sm:w-full"><div className="flex items-center gap-2">
          <IconButton label="Previous week" disabled={!ready || loading} onClick={() => setWeekStart(addEventDays(weekStart, -7))}><ChevronLeft className="h-4 w-4" /></IconButton>
          <span className="flex h-11 items-center rounded-md border border-line bg-white px-3 text-sm font-semibold max-sm:min-w-0 max-sm:flex-1 max-sm:justify-center max-sm:whitespace-nowrap max-sm:px-1 max-sm:text-[13px]">{formatShortDate(weekStart)} – {formatShortDate(addEventDays(weekStart, 6))}</span>
          <IconButton label="Next week" disabled={!ready || loading} onClick={() => setWeekStart(addEventDays(weekStart, 7))}><ChevronRight className="h-4 w-4" /></IconButton>
        </div></Field>
        <ToolbarButton tone={isCurrentWeek ? "dark" : "light"} pressed={isCurrentWeek} disabled={!ready || loading || isCurrentWeek} onClick={() => setWeekStart(currentWeek)}>Today</ToolbarButton>
        <Field label="Venue" className="max-sm:min-w-[200px] max-sm:flex-1"><SelectInput value={venue} onChange={event => setVenue(event.target.value)} disabled={!ready || loading}>
          <option value="">All venues</option>{settings?.venues.map(item => <option key={item} value={item}>{item}</option>)}
        </SelectInput></Field>
        <Field label="View"><ViewModeSwitch value={view} onChange={setView} options={[
          { value: "grid", label: "Grid view", icon: <Grid3X3 className="h-4 w-4" /> }, { value: "list", label: "List view", icon: <List className="h-4 w-4" /> }
        ]} /></Field>
        <ToolbarButton disabled={loading} icon={<RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />} onClick={refresh}>Refresh</ToolbarButton>
        {canWrite ? <button type="button" disabled={!ready || loading} className={`${primaryButton} max-sm:w-full`} onClick={() => setForm({ event: null, date: today, hour: 10 })}><CalendarPlus className="h-4 w-4" />Create event</button> : null}
      </div>
    </div>
    {loadError ? <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{loadError} <button type="button" className="ml-2 underline" onClick={refresh}>Retry</button></div> : null}
    {loading ? <p role="status" className="text-sm text-slate-500">Loading event bookings…</p> : null}
    {view === "grid" ? <CalendarGrid days={days} events={visibleEvents} today={today} onEventClick={openEvent} onSlotClick={canWrite && ready && !loading ? (date, hour) => setForm({ event: null, date, hour }) : undefined} /> : <EventList events={visibleEvents} onEventClick={openEvent} />}
    {form ? <EventFormModal key={form.event?.id || `${form.date}:${form.hour}`} initialDate={form.date} initialHour={form.hour} initialEvent={form.event} venues={settings?.venues || []} canWrite={canWrite} onClose={() => setForm(null)} onDelete={removeEvent} onSave={saveEvent} /> : null}
  </ReservationPageFrame>;
}

function CalendarGrid({ days, events, today, onEventClick, onSlotClick }: { days: string[]; events: EventBooking[]; today: string; onEventClick: (event: EventBooking) => void; onSlotClick?: (date: string, hour: number) => void }) {
  const segments = eventSegments(events, days), layouts = createEventLayouts(segments);
  return <Panel bodyClassName="p-0">
    <div className="relative isolate max-h-[calc(100vh-280px)] overflow-auto max-sm:max-h-[70vh] max-sm:overscroll-contain">
      {/* Phone width fits the time column and three days; swipe through the full week. */}
      <div className="grid min-w-[1180px] grid-cols-[88px_repeat(7,minmax(140px,1fr))] max-sm:min-w-0 max-sm:w-[calc(233.333333%_-_80px)] max-sm:grid-cols-[60px_repeat(7,minmax(0,1fr))]">
        <div className="sticky left-0 top-0 z-40 border-b border-r border-line bg-slate-50 p-4 text-sm font-semibold max-sm:p-2 max-sm:text-xs">TIME</div>
        {days.map(day => <div key={day} className={`sticky top-0 z-30 border-b border-r border-line p-4 text-center max-sm:p-2 ${day === today ? "property-accent-soft" : "bg-slate-50"}`}><p className="text-xs font-semibold text-slate-500">{weekdayLabel(day)}</p><p className="text-base font-semibold">{dateLabel(day)}</p>{day === today ? <p className="property-accent-text mt-1 text-xs font-bold">TODAY</p> : null}</div>)}
        {hours.map(hour => <div key={hour} className="contents">
          <div className="sticky left-0 z-10 h-20 border-b border-r border-line bg-white px-3 py-2 text-right text-xs text-slate-400 max-sm:px-2">{hour === 0 ? "12 AM" : hour < 12 ? `${hour} AM` : hour === 12 ? "12 PM" : `${hour - 12} PM`}</div>
          {days.map(day => <div key={`${day}:${hour}`} role={onSlotClick ? "button" : undefined} tabIndex={onSlotClick ? 0 : undefined} aria-label={onSlotClick ? `Create event on ${day} at ${String(hour).padStart(2, "0")}:00` : undefined}
            onClick={onSlotClick ? () => onSlotClick(day, hour) : undefined}
            onKeyDown={onSlotClick ? e => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onSlotClick(day, hour); } } : undefined}
            className={`relative h-20 border-b border-r border-line text-left hover:bg-slate-50 ${day === today ? "property-accent-soft" : "bg-white"}`}>
            {segments.filter(segment => segment.day === day && Math.floor(segment.start / 60) === hour).map(segment => {
              const event = segment.event, layout = layouts.get(segment.key) || { laneIndex: 0, laneCount: 1 }, width = 100 / layout.laneCount;
              return <button key={segment.key} type="button" onClick={e => { e.stopPropagation(); onEventClick(event); }} title={`${event.title} · ${event.date} ${event.start} to ${event.endDate || event.date} ${event.end}`}
                style={{ top: (segment.start % 60) / 60 * 80 + 2, height: Math.max((segment.end - segment.start) / 60 * 80 - 4, 20), left: `calc(${layout.laneIndex * width}% + 3px)`, width: `calc(${width}% - 6px)` }}
                className={`absolute z-10 flex flex-col items-start justify-start overflow-hidden rounded-md px-2 py-1 text-left text-xs font-semibold shadow-sm hover:z-20 hover:ring-2 hover:ring-blue-300 ${event.status === "Confirmed" ? "bg-emerald-100 text-emerald-800" : event.status === "Tentative" ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-700"}`}>
                <span className="block truncate">{event.title}</span><span className="block truncate font-normal">{segment.day !== event.date ? "Continued · " : ""}{minuteLabel(segment.start)} – {minuteLabel(segment.end)}</span><span className="block truncate font-normal">{event.venue}</span>
              </button>;
            })}
          </div>)}
        </div>)}
      </div>
    </div>
  </Panel>;
}

function EventList({ events, onEventClick }: { events: EventBooking[]; onEventClick: (event: EventBooking) => void }) {
  return <Panel title="Event bookings" subtitle={`${events.length} events found`} bodyClassName="overflow-x-auto">
    {events.length ? <table className="w-full text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr>{["Date", "Time", "Title", "Venue", "Organiser", "Status"].map(title => <th key={title} className="px-5 py-3 font-semibold">{title}</th>)}</tr></thead>
      <tbody>{events.map(event => <tr key={event.id} className="border-t border-line"><td className="whitespace-nowrap px-5 py-3">{formatShortDate(event.date)}{event.endDate && event.endDate !== event.date ? ` – ${formatShortDate(event.endDate)}` : ""}</td><td className="whitespace-nowrap px-5 py-3">{event.start} – {event.end}</td><td className="px-5 py-3"><button type="button" className="property-accent-text text-left font-semibold underline-offset-2 hover:underline" onClick={() => onEventClick(event)}>{event.title}</button></td><td className="px-5 py-3">{event.venue}</td><td className="px-5 py-3">{event.owner}</td><td className="px-5 py-3">{event.status}</td></tr>)}</tbody></table> : <p className="p-5 text-sm text-slate-500">No events in this date range.</p>}
  </Panel>;
}

function EventFormModal({ initialDate, initialHour, initialEvent, venues, canWrite, onClose, onDelete, onSave }: {
  initialDate: string; initialHour: number; initialEvent: EventBooking | null; venues: string[]; canWrite: boolean; onClose: () => void;
  onDelete: (event: EventBooking) => Promise<string | null | undefined>; onSave: (event: EventBooking) => Promise<string | null>;
}) {
  const [event, setEvent] = useState<EventBooking>(() => initialEvent ? { ...initialEvent, endDate: initialEvent.endDate || initialEvent.date } : {
    id: `event-${Date.now()}`, title: "", venue: "", date: initialDate, endDate: initialHour === 23 ? addEventDays(initialDate, 1) : initialDate,
    start: `${String(initialHour).padStart(2, "0")}:00`, end: `${String((initialHour + 1) % 24).padStart(2, "0")}:00`, owner: loadCurrentSessionUser().name, status: "Confirmed", description: ""
  });
  const [error, setError] = useState(""), [saving, setSaving] = useState(false);
  function update<K extends keyof EventBooking>(key: K, value: EventBooking[K]) { setEvent(current => ({ ...current, [key]: value })); }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!canWrite) return;
    setSaving(true); setError(""); const failure = await onSave(event);
    if (failure) { setError(failure); setSaving(false); }
  }
  async function remove() {
    if (!initialEvent || !canWrite) return;
    setSaving(true); setError(""); const failure = await onDelete(initialEvent);
    if (failure !== null) { setError(failure || ""); setSaving(false); }
  }
  return <Modal title={initialEvent ? "Event details" : "Create event"} className="max-sm:max-h-[calc(100dvh-2rem)] max-sm:overscroll-contain" onClose={saving ? () => {} : onClose}>
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={saving || !canWrite} className="space-y-4">
        <Field label="Event title"><TextInput value={event.title} onChange={e => update("title", e.target.value)} maxLength={160} required /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Venue"><TextInput list="event-venue-options" placeholder="e.g. Garden Hall" value={event.venue} onChange={e => update("venue", e.target.value)} maxLength={120} required /><datalist id="event-venue-options">{venues.map(value => <option key={value} value={value} />)}</datalist></Field>
          <Field label="Organiser / contact"><TextInput value={event.owner} onChange={e => update("owner", e.target.value)} maxLength={120} required /></Field>
          <Field label="Start date"><TextInput type="date" value={event.date} onChange={e => { const date = e.target.value; setEvent(current => ({ ...current, date, endDate: !date || current.endDate === current.date ? date : addEventDays(date, 1) })); }} required /></Field>
          <Field label="End date"><TextInput type="date" value={event.endDate || event.date} min={event.date || undefined} max={event.date ? addEventDays(event.date, 1) : undefined} onChange={e => update("endDate", e.target.value)} required /></Field>
          <Field label="Start time"><TextInput type="time" value={event.start} onChange={e => update("start", e.target.value)} required /></Field>
          <Field label="End time"><TextInput type="time" value={event.end} onChange={e => update("end", e.target.value)} required /></Field>
          <Field label="Status"><SelectInput value={event.status} onChange={e => update("status", e.target.value as EventBooking["status"])}><option>Confirmed</option><option>Tentative</option><option>Blocked</option></SelectInput></Field>
        </div>
        <p className="text-xs text-slate-500">For an overnight event, choose the following day as the end date. All three statuses reserve the venue.</p>
        <label className="block text-sm font-semibold">Notes (optional)<textarea value={event.description || ""} onChange={e => update("description", e.target.value)} maxLength={3000} rows={3} className="mt-2 w-full rounded-md border border-line bg-white p-3 font-normal" /></label>
      </fieldset>
      {error ? <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        {initialEvent && canWrite ? <button type="button" onClick={remove} disabled={saving} className="text-sm font-semibold text-rose-600 disabled:opacity-60">Delete event</button> : <span />}
        <div className="flex gap-2"><ToolbarButton disabled={saving} onClick={onClose}>{canWrite ? "Cancel" : "Close"}</ToolbarButton>{canWrite ? <button className={primaryButton} disabled={saving} type="submit">{saving ? "Saving…" : initialEvent ? "Save changes" : "Create event"}</button> : null}</div>
      </div>
    </form>
  </Modal>;
}
