"use client";

import { type Dispatch, type SetStateAction } from "react";
import { formatPropertyTimeRange } from "@/app/lib/property-defaults";
import { PRODUCT_NAME } from "@/app/lib/product-brand";
import { usePropertyAccess } from "@/app/components/property-access-gate";
import type { PropertyDetails } from "./property-types";

export function PropertyInfo({ value, onChange, editing }: { value: PropertyDetails; onChange: Dispatch<SetStateAction<PropertyDetails>>; editing: boolean; setToast: (message: string) => void }) {
  const { permissions } = usePropertyAccess();
  const canManageSubscription = permissions.includes("subscription.manage");
  const set = (key: keyof PropertyDetails, next: string | boolean) => onChange((current) => ({ ...current, [key]: next }));
  const locationQuery = value.latitude && value.longitude
    ? `${value.latitude},${value.longitude}`
    : [value.address, value.city, value.country].filter(Boolean).join(", ");
  const mapUrl = `https://www.google.com/maps?q=${encodeURIComponent(locationQuery)}&z=15&output=embed`;

  return (
    <div className="space-y-8">
      <div className="grid gap-6 xl:grid-cols-[1fr_1fr_1fr]">
        <div className="space-y-5">
          <Input label="Hotel Name" value={value.hotelName} onChange={(v) => set("hotelName", v)} disabled={!editing} />
          <Input label="Platform Name" value={PRODUCT_NAME} disabled />
          <Input label="Hotel GUID" value={value.hotelGuid} onChange={(v) => set("hotelGuid", v)} disabled={!editing} />
          <Input label="Number of Rooms" value={value.numberOfRooms} disabled type="number" />
          <Input label="Plan (owner only)" value={value.plan} onChange={(v) => set("plan", v)} disabled={!editing || !canManageSubscription} />
        </div>
        <div className="space-y-5">
          <Input label="Hotel Type" value={value.hotelType} onChange={(v) => set("hotelType", v)} disabled={!editing} />
          <Input label="Star Category" value={value.starCategory} onChange={(v) => set("starCategory", v)} disabled={!editing} type="number" />
          <Switch label="On Trial (owner only)" checked={value.onTrial} onChange={(v) => set("onTrial", v)} disabled={!editing || !canManageSubscription} />
        </div>
        <section>
          <h2 className="mb-3 text-lg font-semibold">Hotel Logo</h2>
          <div className="rounded-lg border border-line p-5">
            <p className="mb-3 text-sm text-slate-500">Current logo</p>
            <div className="mx-auto grid h-44 max-w-52 place-items-center overflow-hidden rounded-lg border border-line bg-slate-950 text-3xl font-bold text-white">
              {value.logoUrl ? <img src={value.logoUrl} alt="Current hotel logo" className="h-full w-full object-contain" /> : hotelInitials(value.hotelName)}
            </div>
            <p className="mt-4 text-sm text-slate-500">Upload or replace this logo from the Property Image tab.</p>
          </div>
        </section>
      </div>

      <TextArea label="Hotel Description" value={value.description} onChange={(v) => set("description", v)} disabled={!editing} />
      <div className="grid gap-5 md:grid-cols-2">
        <Input label="Hotel Address" value={value.address} onChange={(v) => set("address", v)} disabled={!editing} /><Input label="City" value={value.city} onChange={(v) => set("city", v)} disabled={!editing} />
        <Input label="Zip Code" value={value.zipCode} onChange={(v) => set("zipCode", v)} disabled={!editing} /><Input label="Country" value={value.country} onChange={(v) => set("country", v)} disabled={!editing} />
        <Input label="Hotel Phone" value={value.phone} onChange={(v) => set("phone", v)} disabled={!editing} /><Input label="Hotel Email" value={value.email} onChange={(v) => set("email", v)} disabled={!editing} type="email" />
        <Input label="Hotel Website" value={value.website} onChange={(v) => set("website", v)} disabled={!editing} /><Input label="Home Currency" value={value.homeCurrency} onChange={(v) => set("homeCurrency", v)} disabled={!editing} />
        <Input label="Language Code" value={value.languageCode} onChange={(v) => set("languageCode", v)} disabled={!editing} /><Input label="Timezone" value={value.timezone} onChange={(v) => set("timezone", v)} disabled={!editing} />
        <Input label="IBE Logo Width" value={value.ibeLogoWidth} onChange={(v) => set("ibeLogoWidth", v)} disabled={!editing} type="number" />
        <Input label="IBE Logo Height" value={value.ibeLogoHeight} onChange={(v) => set("ibeLogoHeight", v)} disabled={!editing} type="number" /><Input label="Support PIN (managed by security team)" value="" disabled />
      </div>

      <section aria-label="Check-in and check-out times">
        <h2 className="text-lg font-semibold">Check-in and check-out times</h2>
        <p className="mb-5 mt-2 text-sm text-slate-500">
          Times use {value.timezone}. A To time earlier than From ends on the next day.
        </p>
        <div className="grid gap-5 md:grid-cols-2">
          <StayTimeRange
            label="Check-in"
            from={value.checkInTimeFrom}
            to={value.checkInTimeTo}
            onFromChange={(next) => set("checkInTimeFrom", next)}
            onToChange={(next) => set("checkInTimeTo", next)}
            disabled={!editing}
          />
          <StayTimeRange
            label="Check-out"
            from={value.checkOutTimeFrom}
            to={value.checkOutTimeTo}
            onFromChange={(next) => set("checkOutTimeFrom", next)}
            onToChange={(next) => set("checkOutTimeTo", next)}
            disabled={!editing}
          />
        </div>
      </section>
      <TextArea label="Invoice Footer" value={value.invoiceFooter} onChange={(v) => set("invoiceFooter", v)} disabled={!editing} />
      <TextArea label="Invoice Notes" value={value.invoiceNotes} onChange={(v) => set("invoiceNotes", v)} disabled={!editing} />

      <section><h2 className="mb-4 text-lg font-semibold">System Metadata</h2><div className="grid gap-5 md:grid-cols-2">
        <Input label="Created On" value={value.createdOn} disabled /><Input label="Created Timestamp" value={value.createdTimestamp} disabled /><Input label="Last Updated On" value={value.lastUpdatedOn} disabled /><Input label="Last Updated Timestamp" value={value.lastUpdatedTimestamp} disabled /><Input label="Last Updated By (User GUID)" value={value.lastUpdatedBy} disabled />
      </div></section>
      <section><h2 className="mb-4 text-lg font-semibold">Channel Manager</h2><div className="grid gap-5 md:grid-cols-2">
        <Input label="CM Property ID" value={value.cmPropertyId} onChange={(v) => set("cmPropertyId", v)} disabled={!editing} /><Switch label="CM Active" checked={value.cmActive} onChange={(v) => set("cmActive", v)} disabled={!editing} />
        <Input label="Latitude" value={value.latitude} onChange={(v) => set("latitude", v)} disabled={!editing} /><Input label="Longitude" value={value.longitude} onChange={(v) => set("longitude", v)} disabled={!editing} />
      </div><p className="mb-2 mt-5 text-sm font-semibold">Location on Map</p><iframe title="Property location" src={mapUrl} width="600" height="450" className="h-[450px] w-full rounded-lg border-0" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" /></section>
    </div>
  );
}

function StayTimeRange({ label, from, to, onFromChange, onToChange, disabled }: {
  label: string;
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <fieldset className="rounded-lg border border-line px-4 pb-4 pt-2">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      <div className="grid grid-cols-2 gap-4">
        <Input label="From" ariaLabel={label + " from"} value={from} onChange={onFromChange} disabled={disabled} type="time" />
        <Input label="To" ariaLabel={label + " to"} value={to} onChange={onToChange} disabled={disabled} type="time" />
      </div>
      <p className="mt-3 text-sm text-slate-500">{formatPropertyTimeRange(from, to) || "Choose From and To times."}</p>
    </fieldset>
  );
}

function Input({ label, ariaLabel, value, onChange, disabled, type = "text" }: { label: string; ariaLabel?: string; value: string; onChange?: (value: string) => void; disabled?: boolean; type?: string }) { return <label className="block"><span className="mb-2 block text-sm font-semibold">{label}</span><input aria-label={ariaLabel} type={type} value={value} onChange={(e) => onChange?.(e.target.value)} disabled={disabled} className="focus-ring h-11 w-full rounded-md border border-line bg-white px-3 text-sm disabled:bg-slate-50 disabled:text-slate-500" /></label>; }
function TextArea({ label, value, onChange, disabled }: { label: string; value: string; onChange: (value: string) => void; disabled: boolean }) { return <label className="block"><span className="mb-2 block text-sm font-semibold">{label}</span><textarea value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} className="focus-ring min-h-28 w-full rounded-md border border-line bg-white p-3 text-sm disabled:bg-slate-50 disabled:text-slate-500" /></label>; }
function Switch({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (value: boolean) => void; disabled: boolean }) { return <label className="flex min-h-11 items-center gap-3 text-sm font-semibold"><span>{label}</span><button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className={`relative h-7 w-12 rounded-full transition ${checked ? "bg-ocean" : "bg-slate-300"} disabled:opacity-50`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${checked ? "left-6" : "left-1"}`} /></button><span className="text-xs text-slate-500">{checked ? "Yes" : "No"}</span></label>; }

function hotelInitials(hotelName: string) {
  return hotelName.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("").toUpperCase() || "HT";
}
