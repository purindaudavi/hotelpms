"use client";

import { useEffect, useState } from "react";
import { api, getApiErrorMessage } from "@/app/lib/api";
import { IbeWebsiteKeyPanel } from "./ibe-website-key-panel";

export type PublicSharing = {
  hotelDetails: boolean;
  branding: boolean;
  stayTimes: boolean;
  policies: boolean;
  roomDetails: boolean;
  availability: boolean;
  bookings: boolean;
};

export const defaultPublicSharing: PublicSharing = {
  hotelDetails: true, branding: true, stayTimes: true, policies: true,
  roomDetails: true, availability: true, bookings: true
};

const permissions: Array<{ key: keyof PublicSharing; label: string }> = [
  { key: "hotelDetails", label: "Hotel name and location" },
  { key: "branding", label: "Hotel logo, banner and colour" },
  { key: "stayTimes", label: "Check-in and check-out times" },
  { key: "policies", label: "Cancellation, child and tax policies" },
  { key: "roomDetails", label: "Room descriptions, amenities and guest limits" },
  { key: "availability", label: "Available room types, rates and currency" },
  { key: "bookings", label: "Accept website bookings" }
];

type Activity = {
  id: string; operation: string; origin: string; status_code: number;
  data_shared: string[]; check_in: string; check_out: string; integration_id?: string; integration_name?: string;
  room_options?: number; reservation_no: string; created_at: string;
};

type ConnectionActivity = {
  website_origin: string; last_success_at: string | null;
  last_success_origin: string; recent_activity: boolean; retention_days: number;
  activities: Activity[];
};

const operationLabels: Record<string, string> = {
  hotel_details: "Hotel details requested",
  availability: "Rooms and rates searched",
  booking_created: "Website booking received",
  payment_update: "Website payment status received",
  booking_retrieved: "Existing booking confirmation retrieved",
  booking_failed: "Booking attempt failed",
  request_failed: "Request failed"
};

const fieldLabels: Record<string, string> = {
  today: "Hotel calendar date", childFriendly: "Child guest setting", bannerPosition: "Banner placement",
  name: "Hotel name", location: "Location", logo: "Logo", banner: "Banner",
  headerColour: "Colour", checkIn: "Check-in time", checkOut: "Check-out time",
  childPolicy: "Child policy", capabilities: "Booking availability settings",
  roomTypeId: "Room type", roomName: "Room name", nights: "Nights",
  currency: "Currency", total: "Stay price", refundable: "Refund terms",
  cancellationPolicy: "Cancellation policy", conditions: "Stay policies",
  description: "Room description", amenities: "Amenities",
  maximumAdults: "Adult limit", maximumChildren: "Child limit",
  booking_confirmation: "Booking confirmation"
};

function timestamp(value: string) {
  return new Date(value).toLocaleString();
}

export function IbeConnectionPanel({ propertyId, sharing, websiteOrigin, savedVersion, onSharingChange, onWebsiteChange }: {
  propertyId: string; sharing: PublicSharing; websiteOrigin: string; savedVersion: number;
  onSharingChange: (sharing: PublicSharing) => void; onWebsiteChange: (origin: string) => void;
}) {
  const [activity, setActivity] = useState<ConnectionActivity | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const apiAddress = (api.defaults.baseURL || "http://localhost:3500/api").replace(/\/+$/, "")
    + "/public/ibe/" + encodeURIComponent(propertyId);

  useEffect(() => {
    let cancelled = false;
    let loading = false;
    const controller = new AbortController();
    async function load() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const response = await api.get<ConnectionActivity>("/properties/" + encodeURIComponent(propertyId) + "/ibe-activity", { signal: controller.signal });
        if (!cancelled) {
          setActivity(response.data);
          setError("");
        }
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err, "API activity could not be loaded."));
      } finally { loading = false; }
    }
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    const onVisible = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [propertyId, savedVersion, refresh]);

  function toggle(key: keyof PublicSharing, checked: boolean) {
    const next = { ...sharing, [key]: checked };
    if (key === "availability" && !checked) next.bookings = false;
    if (key === "bookings" && checked) next.availability = true;
    onSharingChange(next);
  }

  return (
    <div className="space-y-5 border-t border-line pt-5">
      <div className="space-y-3">
        <h3 className="font-semibold text-ink">Website connection</h3>
        <label className="block max-w-2xl space-y-1.5 text-sm font-medium">
          <span>Customer website address</span>
          <input type="url" placeholder="http://localhost:3003" value={websiteOrigin}
            onChange={(event) => onWebsiteChange(event.target.value)}
            className="block w-full rounded-md border border-line bg-white px-3 py-2.5" />
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          <span>Website API address for this property</span>
          <input readOnly value={apiAddress} onFocus={(event) => event.target.select()}
            className="block w-full rounded-md border border-line bg-slate-50 px-3 py-2.5 font-mono text-xs" />
        </label>
        <p className="text-xs text-slate-500">Give this API address and a website key to the website developer. Save settings with Save IBE settings.</p>
      </div>

      <div className="space-y-3">
        <IbeWebsiteKeyPanel key={propertyId} propertyId={propertyId} websiteOrigin={websiteOrigin} onChanged={() => setRefresh((value) => value + 1)} />
        <h3 className="font-semibold text-ink">Data shared with the website</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {permissions.map(({ key, label }) => (
            <label key={key} className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" checked={sharing[key]} onChange={(event) => toggle(key, event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-blue-600" />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <p className="text-xs text-slate-500">Disabling rooms and rates also disables new website bookings.</p>
      </div>

      <div className="space-y-3 border-t border-line pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="font-semibold text-ink">API activity</h3>
            <p className="flex items-center gap-2 text-sm" role="status">
              <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: activity?.recent_activity ? "#10b981" : "#94a3b8" }} />
              {activity ? activity.recent_activity ? "Recent successful activity" : activity.last_success_at ? "No recent activity" : "Waiting for the first successful request" : "Loading activity…"}
            </p>
            {activity?.last_success_at ? (
              <p className="text-xs text-slate-500">
                Last success {timestamp(activity.last_success_at)}
                {activity.last_success_origin ? " · " + activity.last_success_origin : ""}
              </p>
            ) : null}
          </div>
          <button type="button" onClick={() => setRefresh((value) => value + 1)}
            className="rounded-md border border-line px-3 py-2 text-sm font-semibold">Refresh activity</button>
        </div>
        <p className="text-xs text-slate-500">
          Connection status uses successful requests authenticated with the current website key. The website address is the one registered when that key was generated.
        </p>
        {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
        {activity?.activities.length === 0 ? <p className="text-sm text-slate-500">Open the customer website and search for rooms to see activity here.</p> : null}
        <div className="max-h-[28rem] space-y-2 overflow-y-auto">
        {activity?.activities.map((entry) => (
          <details key={entry.id} className="rounded-lg border border-line px-4 py-3">
            <summary className="cursor-pointer text-sm">
              <span className="font-semibold">{operationLabels[entry.operation] || entry.operation}</span>
              <span className={`ml-2 text-xs ${entry.status_code >= 400 ? "text-red-600" : "text-emerald-600"}`}>
                {entry.status_code >= 400 ? "Unsuccessful" : "Successful"}
              </span>
              <span className="ml-3 text-xs text-slate-500">{timestamp(entry.created_at)}</span>
              {entry.reservation_no ? <span className="ml-3 font-medium">{entry.reservation_no}</span> : null}
            </summary>
            <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-xs text-slate-500">
              <p>Website integration {entry.integration_name || "Unauthenticated / historical request"}</p>
              <p>Registered website {entry.integration_id ? entry.origin : "No authenticated website"}</p>
              {entry.check_in ? <p>Stay {entry.check_in} to {entry.check_out}</p> : null}
              {entry.room_options !== undefined ? <p>{entry.room_options} room options returned</p> : null}
              <p>Data returned {entry.data_shared.length ? entry.data_shared.map((key) => fieldLabels[key] || key).join(", ") : "No booking data"}</p>
              <p>HTTP {entry.status_code}</p>
            </div>
          </details>
        ))}
        </div>
        <p className="text-xs text-slate-500">Latest 50 requests · Activity kept for 30 days · Updates every 30 seconds</p>
      </div>
    </div>
  );
}
