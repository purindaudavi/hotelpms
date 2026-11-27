"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { RoomTypeRecord } from "@/app/components/modules/rooms-rates/types";
import type { RatePlan } from "@/app/components/modules/front-desk/types";
import { getRatePlans, getRateQuote, getRatesApiErrorMessage, type RateQuote } from "@/app/lib/rates-api";

type Props = {
  propertyId: string;
  rooms: RoomTypeRecord[];
  today: string;
  tomorrow: string;
};

export function IbeRatePreview({ propertyId, rooms, today, tomorrow }: Props) {
  const [plans, setPlans] = useState<RatePlan[]>([]);
  const [roomId, setRoomId] = useState(rooms[0]?.id ?? "");
  const [planId, setPlanId] = useState("");
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(tomorrow);
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [quote, setQuote] = useState<RateQuote | null>(null);
  const [plansError, setPlansError] = useState("");
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getRatePlans(propertyId).then((result) => {
      if (!cancelled) setPlans(result.filter((plan) => plan.active));
    }).catch((err) => {
      if (!cancelled) setPlansError(getRatesApiErrorMessage(err));
    }).finally(() => {
      if (!cancelled) setLoadingPlans(false);
    });
    return () => { cancelled = true; };
  }, [propertyId, reload]);

  const roomPlans = plans.filter((plan) => Object.hasOwn(plan.roomTypeRates, roomId));
  const ratePlanId = roomPlans.some((plan) => plan.id === planId) ? planId : roomPlans[0]?.id ?? "";
  const control = "h-11 w-full rounded-md border border-line bg-white px-3 text-sm";

  async function previewRate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working || !ratePlanId || !roomId || checkOut <= checkIn) return;
    setWorking(true);
    setError("");
    setQuote(null);
    try {
      setQuote(await getRateQuote({ propertyId, ratePlanId, roomTypeId: roomId, checkIn, checkOut, adults, children, dayRoom: false }));
    } catch (err) {
      setError(getRatesApiErrorMessage(err));
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="space-y-4 rounded-lg border border-line bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-2xl font-semibold">Preview a PMS rate</h2>
        <p className="mt-1 text-sm text-slate-500">Uses saved rate plans and daily prices. This preview checks pricing rules only.</p>
      </div>
      {loadingPlans ? <p role="status" className="text-sm text-slate-500">Loading rate plans…</p> : !plansError ? (
        <form onSubmit={previewRate} onChange={() => { setQuote(null); setError(""); }} className="space-y-4">
          <fieldset disabled={working} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="grid gap-1 text-sm font-medium">Room type
              <select className={control} value={roomId} onChange={(event) => setRoomId(event.target.value)} required>
                {!rooms.length ? <option value="">No active room types</option> : null}
                {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">Rate plan
              <select className={control} value={ratePlanId} onChange={(event) => setPlanId(event.target.value)} required>
                {!roomPlans.length ? <option value="">No active plan for this room type</option> : null}
                {roomPlans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name} ({plan.currency})</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">Check-in
              <input className={control} type="date" value={checkIn} onChange={(event) => setCheckIn(event.target.value)} required />
            </label>
            <label className="grid gap-1 text-sm font-medium">Check-out
              <input className={control} type="date" value={checkOut} onChange={(event) => setCheckOut(event.target.value)} required />
            </label>
            <label className="grid gap-1 text-sm font-medium">Adults
              <input className={control} type="number" min={1} value={adults} onChange={(event) => setAdults(Number(event.target.value))} required />
            </label>
            <label className="grid gap-1 text-sm font-medium">Children
              <input className={control} type="number" min={0} value={children} onChange={(event) => setChildren(Number(event.target.value))} required />
            </label>
          </fieldset>
          <button type="submit" disabled={working || !roomId || !ratePlanId || !checkIn || checkOut <= checkIn}
            className="rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {working ? "Checking rate…" : "Show rate"}
          </button>
        </form>
      ) : null}
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
      {plansError ? (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-red-600">{plansError}</p>
          <button type="button" className="text-sm font-semibold text-blue-600" onClick={() => {
            setLoadingPlans(true);
            setPlansError("");
            setReload((current) => current + 1);
          }}>Retry loading rate plans</button>
        </div>
      ) : null}
      {quote ? (
        <div role="status" className="rounded-lg border border-line bg-slate-50 p-4">
          <p className="text-sm text-slate-500">{quote.roomTypeName} · {quote.ratePlanName} · {quote.nights} {quote.nights === 1 ? "night" : "nights"}</p>
          <p className="mt-1 text-xl font-semibold">{formatAmount(quote.total, quote.currency)}</p>
          <dl className="mt-3 grid gap-1 text-sm">
            {quote.nightlyRates.map((night) => (
              <div key={night.date} className="flex justify-between gap-4">
                <dt>{night.date}</dt>
                <dd>{formatAmount(night.amount, quote.currency)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </section>
  );
}

function formatAmount(value: number, currency: string) {
  return new Intl.NumberFormat("en-LK", { style: "currency", currency, currencyDisplay: "code" }).format(value);
}

