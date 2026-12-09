"use client";

import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, Palette, RotateCcw, Save } from "lucide-react";
import { isHexColor, roomStatusOptions } from "@/app/lib/property-theme";
import type { ThemeSettings } from "./property-types";

const accents = [
  { name: "Blue", color: "#3b82f6" },
  { name: "Green", color: "#22c55e" },
  { name: "Purple", color: "#a855f7" },
  { name: "Red", color: "#ef4444" },
  { name: "Orange", color: "#f97316" },
  { name: "Pink", color: "#ec4899" }
];

const descriptions: Record<string, string> = {
  "Confirmed Reservation": "Confirmed bookings",
  Tentative: "Tentative reservations",
  "Checked-out": "Guests who have checked out",
  "Checked-in": "Guests currently checked in",
  Cancelled: "Cancelled reservations",
  "No Show": "Guests who did not show up",
  "No-Show (Surcharge)": "No-show with a surcharge applied",
  Block: "Blocked rooms",
  "OUT OF ORDER": "Rooms that are out of order",
  InvalidCC: "Reservations with an invalid credit card"
};

type ThemeTabProps = {
  value: ThemeSettings;
  savedValue: ThemeSettings;
  loading?: boolean;
  setValue: Dispatch<SetStateAction<ThemeSettings>>;
  defaults: ThemeSettings;
  onSave: (theme: ThemeSettings) => Promise<void>;
};

export function ThemeTab({ value, savedValue, loading = false, setValue, defaults, onSave }: ThemeTabProps) {
  const [draftColors, setDraftColors] = useState(value.statusColors);
  const [draftRoomColors, setDraftRoomColors] = useState(value.roomStatusColors);
  const [saving, setSaving] = useState(false);
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const hasUnsavedColors = !loading && (
    value.accent !== savedValue.accent ||
    Object.entries(savedValue.statusColors).some(([status, color]) => draftColors[status] !== color) ||
    roomStatusOptions.some(({ key }) => draftRoomColors[key] !== savedValue.roomStatusColors[key])
  );

  function goToSave() {
    const button = saveButtonRef.current;
    if (!button) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    button.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
    if (!button.disabled) button.focus({ preventScroll: true });
  }

  useEffect(() => {
    setDraftColors(value.statusColors);
  }, [value.statusColors]);
  useEffect(() => {
    setDraftRoomColors(value.roomStatusColors);
  }, [value.roomStatusColors]);

  async function saveColors() {
    const next = { ...value, statusColors: draftColors, roomStatusColors: draftRoomColors, mode: "light" as const, autoDetect: false };
    setSaving(true);
    setValue(next);
    try { await onSave(next); } finally { setSaving(false); }
  }

  return (
    <div className="space-y-7">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-semibold"><Palette />Theme Colors</h2>
        <p className="mt-1 text-sm text-slate-500">
           These colors apply in both night and light modes.
        </p>
      </div>

      <Section title="Accent Color" subtitle="Used for shared buttons, active navigation and highlights across the PMS.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accents.map((accent) => (
            <button key={accent.name} type="button" onClick={() => setValue({ ...value, accent: accent.color })} className={`flex h-14 items-center gap-3 rounded-md border-2 px-4 font-semibold ${value.accent === accent.color ? "border-current" : "border-line"}`} style={{ color: value.accent === accent.color ? accent.color : undefined }}>
              <span className="h-7 w-7 rounded-full" style={{ background: accent.color }} />{accent.name}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Preview" subtitle="Preview the accent color before saving.">
        <div className="rounded-lg border border-line bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-4"><h3 className="text-lg font-semibold">Sample Content</h3><button type="button" className="rounded-md px-4 py-2 font-semibold text-white" style={{ background: value.accent }}>Sample Button</button></div>
          <p className="my-5 text-slate-500">Status colors below are used by Front Desk, Bookings and reservation details.</p>
        </div>
      </Section>

      <Section title="Reservation Status Colors" subtitle="Use one consistent color for each reservation status throughout the PMS.">
        <div className="pms-card-stack">
          {Object.entries(draftColors).map(([status, color]) => (
            <div key={status} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-4">
              <div className="flex items-center gap-3"><span className="h-5 w-5 rounded-full" style={{ background: isHexColor(color) ? color : "transparent" }} /><div><p className="font-semibold">{status}</p><p className="text-sm text-slate-500">{descriptions[status]}</p></div></div>
              <div className="flex items-center gap-2"><input type="color" value={isHexColor(color) ? color : "#000000"} onChange={(event) => setDraftColors({ ...draftColors, [status]: event.target.value })} className="h-10 w-14" /><input value={color} onChange={(event) => setDraftColors({ ...draftColors, [status]: event.target.value })} className={`h-10 w-28 rounded border px-2 font-mono text-sm ${isHexColor(color) ? "border-line" : "border-red-500"}`} aria-invalid={!isHexColor(color)} /></div>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-2 rounded-lg bg-slate-50 p-4">{Object.entries(draftColors).map(([status, color]) => <span key={status} className="rounded px-3 py-1 text-sm font-semibold text-white" style={{ background: isHexColor(color) ? color : "#6b7280" }}>{status}</span>)}</div>
      </Section>

      <Section title="Front Desk Room Status Colors" subtitle="Customize the indicator beside each room number. It shows the room's current status, regardless of the dates displayed in the grid.">
        <div className="pms-card-stack">
          {roomStatusOptions.map(({ key, label, description }) => (
            <div key={key} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-4">
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="h-5 w-5 rounded-full ring-1 ring-slate-400/40" style={{ backgroundColor: isHexColor(draftRoomColors[key]) ? draftRoomColors[key] : "transparent" }} />
                <div><p className="font-semibold">{label}</p><p className="text-sm text-slate-500">{description}</p></div>
              </div>
              <div className="flex items-center gap-2">
                <input type="color" aria-label={`${label} room indicator color`} value={isHexColor(draftRoomColors[key]) ? draftRoomColors[key] : "#000000"} onChange={(event) => setDraftRoomColors({ ...draftRoomColors, [key]: event.target.value })} className="h-10 w-14" />
                <input aria-label={`${label} room indicator hex color`} value={draftRoomColors[key]} onChange={(event) => setDraftRoomColors({ ...draftRoomColors, [key]: event.target.value })} className={`h-10 w-28 rounded border px-2 font-mono text-sm ${isHexColor(draftRoomColors[key]) ? "border-line" : "border-red-500"}`} aria-invalid={!isHexColor(draftRoomColors[key])} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-slate-500">Occupied, maintenance and out-of-order rooms keep their operational indicator. Vacant rooms show Dirty, Cleaning or Clean / Available.</p>
      </Section>

      <div className="flex flex-wrap gap-3">
        <button ref={saveButtonRef} type="button" onClick={() => void saveColors()} disabled={loading || saving || [...Object.values(draftColors), ...Object.values(draftRoomColors)].some((color) => !isHexColor(color))} className="focus-ring h-11 rounded-md px-5 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50" style={{ background: value.accent }}>{saving ? "Saving..." : "Save Theme Colors"}</button>
        <button type="button" disabled={loading || saving} onClick={() => { setValue(savedValue); setDraftColors(savedValue.statusColors); setDraftRoomColors(savedValue.roomStatusColors); }} className="inline-flex h-11 items-center gap-2 rounded-md border border-line px-5 font-semibold disabled:opacity-50"><RotateCcw className="h-4 w-4" />Undo Changes</button>
      </div>

      <Section title="Reset Colors" subtitle="Restore the default accent, reservation and room indicator colors.">
        <button type="button" disabled={saving} onClick={async () => { setSaving(true); setValue(defaults); setDraftColors(defaults.statusColors); setDraftRoomColors(defaults.roomStatusColors); try { await onSave(defaults); } finally { setSaving(false); } }} className="rounded-md border border-line px-5 py-3 font-semibold disabled:opacity-50">Reset Colors</button>
      </Section>

      {hasUnsavedColors && typeof document !== "undefined" ? createPortal(
        <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" role="status" aria-live="polite">
          <button type="button" onClick={goToSave} aria-label="Unsaved theme colors. Go to Save Theme Colors"
            className="property-theme-save-reminder pointer-events-auto absolute bottom-5 right-4 flex w-[calc(100%-2rem)] max-w-sm items-center gap-3 rounded-lg border border-line bg-white p-4 text-left shadow-lg sm:right-6">
            <span aria-hidden="true" className="property-accent-soft property-accent-text grid h-10 w-10 shrink-0 place-items-center rounded-lg"><Save className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink">Unsaved theme colors</span><span className="mt-0.5 block text-xs text-slate-500">Go to Save Theme Colors</span></span>
            <ArrowDown aria-hidden="true" className="property-accent-text h-5 w-5 shrink-0" />
          </button>
        </div>, document.body
      ) : null}
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return <section className="rounded-lg border border-line p-6"><h3 className="text-2xl font-semibold">{title}</h3><p className="mb-6 mt-1 text-slate-500">{subtitle}</p>{children}</section>;
}
