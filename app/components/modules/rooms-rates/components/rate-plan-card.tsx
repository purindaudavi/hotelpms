"use client";

import { useState, type FormEvent } from "react";
import { CalendarDays, Check, ChevronDown, Edit3, LockKeyhole, X } from "lucide-react";
import type { RatePlan, RoomTypeRecord } from "../types";
import { StatusPill, ToolbarButton } from "./rooms-rates-ui";

export function RatePlanCard({ plan, roomTypes, busy, onEdit, onToggle, onSavePrice }: {
  plan: RatePlan;
  roomTypes: RoomTypeRecord[];
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onSavePrice: (roomTypeId: string, amount: number) => Promise<void>;
}) {
  const [editingRoomId, setEditingRoomId] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const disabled = busy || saving;
  const dateLabel = (value: string) => new Date(value.slice(0, 10) + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const priceLabel = (value: number) => value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function editPrice(roomType: RoomTypeRecord) {
    setEditingRoomId(roomType.id);
    setAmount(plan.roomTypeRates[roomType.id]?.toString() ?? "");
    setError("");
  }

  async function savePrice(event: FormEvent) {
    event.preventDefault();
    if (disabled || plan.locked) return;
    const price = Number(amount);
    if (!amount.trim() || !Number.isFinite(price) || price < 0) {
      setError("Enter a price of zero or more.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSavePrice(editingRoomId, price);
      setEditingRoomId("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The price could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article aria-label={`Rate plan: ${plan.name}`} className="overflow-hidden rounded-xl border border-line bg-white shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-4 p-5 lg:p-6">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="break-words text-xl font-semibold text-ink">{plan.name}</h3>
            <StatusPill active={plan.active}>{plan.active ? "Active" : "Disabled"}</StatusPill>
            {plan.locked ? <span className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs font-medium text-slate-600"><LockKeyhole className="h-3.5 w-3.5" />Locked</span> : null}
          </div>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
            <span className="rounded border border-line px-2 py-0.5 font-mono text-xs text-slate-600">{plan.code}</span>
            <span>{plan.mealPlan}</span><span aria-hidden="true">·</span><span>{plan.currency}</span>
            <span aria-hidden="true">·</span><span>{plan.refundable ? "Refundable" : "Non-refundable"}</span>
            {plan.resident ? <><span aria-hidden="true">·</span><span>Resident rate</span></> : null}
          </p>
        </div>
        <ToolbarButton icon={<Edit3 className="h-4 w-4" />} onClick={onEdit} disabled={disabled}>Edit plan &amp; policies</ToolbarButton>
      </header>

      <div className="border-y border-line">
        <div className="flex items-center justify-between gap-3 bg-slate-50 px-5 py-3 text-sm text-slate-500 lg:px-6">
          <span className="font-medium">Room prices per night</span>
          <span>{roomTypes.length} room {roomTypes.length === 1 ? "type" : "types"}</span>
        </div>
        <ul className="divide-y divide-line">
          {roomTypes.map((roomType) => (
            <li key={roomType.id} className="px-5 py-4 lg:px-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="break-words text-sm font-semibold text-ink">{roomType.name}</h4>
                  <p className="mt-1 text-sm text-slate-500">{roomType.rooms.length} physical {roomType.rooms.length === 1 ? "room" : "rooms"}</p>
                </div>
                {editingRoomId !== roomType.id ? (
                  <div className="flex items-center gap-3">
                    <p className="text-base font-semibold tabular-nums text-ink">
                      {Number.isFinite(plan.roomTypeRates[roomType.id]) ? <><span className="mr-1.5 text-sm font-normal text-slate-500">{plan.currency}</span>{priceLabel(plan.roomTypeRates[roomType.id])}</> : <span className="text-sm text-amber-700">Price not set</span>}
                    </p>
                    <button type="button" disabled={disabled || plan.locked} onClick={() => editPrice(roomType)}
                      aria-label={`Edit nightly price for ${roomType.name}`} title={plan.locked ? "Unlock this plan in Edit plan & policies to change prices" : `Edit ${roomType.name} price`}
                      className="focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">
                      <Edit3 className="h-4 w-4" />
                    </button>
                  </div>
                ) : null}
              </div>
              {editingRoomId === roomType.id ? (
                <form onSubmit={savePrice} aria-label={`Edit ${roomType.name} price`} className="mt-3 space-y-2">
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="min-w-0 flex-1 basis-40 text-sm font-medium text-slate-600">
                      Nightly price ({plan.currency})
                      <input autoFocus type="number" min="0" step="0.01" required value={amount} disabled={saving}
                        onChange={(event) => { setAmount(event.target.value); setError(""); }} aria-invalid={Boolean(error)}
                        aria-describedby={error ? `price-error-${plan.id}` : undefined}
                        className="focus-ring mt-1 block h-11 w-full rounded-md border border-line bg-white px-3 text-sm text-ink" />
                    </label>
                    <ToolbarButton type="submit" tone="dark" icon={<Check className="h-4 w-4" />} disabled={disabled}>{saving ? "Saving..." : "Save price"}</ToolbarButton>
                    <button type="button" aria-label="Cancel price edit" onClick={() => { setEditingRoomId(""); setError(""); }} disabled={saving}
                      className="focus-ring flex h-11 w-11 items-center justify-center rounded-md border border-line text-slate-500 disabled:opacity-40"><X className="h-4 w-4" /></button>
                  </div>
                  <p className="text-sm text-slate-500">Only {roomType.name}'s price in this plan will change.</p>
                  {error ? <p id={`price-error-${plan.id}`} role="alert" className="text-sm text-rose-600">{error}</p> : null}
                </form>
              ) : null}
            </li>
          ))}
        </ul>
        {!roomTypes.length ? <p className="px-5 py-4 text-sm text-slate-500">Add an active room type to configure prices.</p> : null}
      </div>

      <footer className="space-y-4 p-5 lg:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="inline-flex items-center gap-2 text-sm text-slate-500"><CalendarDays className="h-4 w-4 shrink-0" />{dateLabel(plan.validFrom)} – {dateLabel(plan.validTo)}</p>
          <button type="button" disabled={disabled} onClick={onToggle} className="focus-ring rounded px-1 py-1 text-sm font-semibold text-slate-600 hover:underline disabled:opacity-40">{busy ? "Saving..." : plan.active ? "Disable plan" : "Enable plan"}</button>
        </div>
        {plan.mealPlan !== "Room Only" ? <p className="text-sm text-slate-500">Meal allocation: {plan.mealAllocation?.name || "Not linked"}</p> : null}
        <details className="group rounded-lg border border-line">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-slate-600">
            Cancellation policy<ChevronDown className="h-4 w-4 shrink-0 transition group-open:rotate-180" />
          </summary>
          <p className="whitespace-pre-wrap break-words border-t border-line px-4 py-3 text-sm leading-relaxed text-slate-500">{plan.cancellationPolicy}</p>
        </details>
      </footer>
    </article>
  );
}
