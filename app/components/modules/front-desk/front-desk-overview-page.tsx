"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { getFrontDeskOverview, type FrontDeskOverview } from "@/app/lib/front-desk-overview-api";
import { getApiErrorMessage } from "@/app/lib/api";
import { useVisibleAutoRefresh } from "@/app/lib/use-visible-auto-refresh";
import { FrontDeskOverviewCards } from "./components/front-desk-overview-cards";
import { RoomsNowPanel } from "./components/rooms-now-panel";

export function FrontDeskOverviewPage({ propertyId }: { propertyId: string }) {
  const [data, setData] = useState<FrontDeskOverview | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async (_quiet: boolean, signal: AbortSignal) => {
    try {
      const overview = await getFrontDeskOverview(propertyId, signal);
      if (signal.aborted) return false;
      setData(overview); setError(""); return true;
    } catch (failure) {
      if (!signal.aborted) setError(getApiErrorMessage(failure, "Could not refresh the Front Desk overview."));
      return false;
    }
  }, [propertyId]);
  const { refresh } = useVisibleAutoRefresh(load, { intervalMs: 30_000 });
  const overview = data?.property_id === propertyId ? data : null;
  const updatedTime = overview ? new Intl.DateTimeFormat("en-GB", {
    timeZone: overview.timezone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  }).format(new Date(overview.generated_at)) : "";
  return <main className="pms-page pms-metric-section">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-3xl font-bold">Front Desk overview</h1><p className="mt-2 text-sm text-slate-500">Daily operations{overview ? ` · ${overview.as_of} · ${overview.timezone}` : " · Loading…"}</p></div>
      {overview ? <p className="text-xs text-slate-500"><time dateTime={overview.generated_at}>Updated {updatedTime}</time></p> : null}
    </header>
    {error ? <div role="status" className="flex flex-wrap items-center gap-3 text-sm text-amber-700"><span>{error}{overview ? " Showing the last successful update." : ""}</span><button type="button" className="font-semibold underline" onClick={() => void refresh()}>Retry</button></div> : null}
    <FrontDeskOverviewCards overview={overview} />
    <RoomsNowPanel rooms={overview?.rooms_now ?? null} propertyId={propertyId} />
    <div className="flex flex-wrap gap-3">{[["front-desk", "Open Front Desk"], ["reservation/arrivals", "View arrivals"], ["reservation/departures", "View departures"], ["financials/invoices", "Guest invoices & payments"]].map(([path, title]) => <Link key={path} href={`/properties/${propertyId}/${path}`} className="rounded-lg border border-line bg-white px-24 py-3 text-sm font- text-black">{title}</Link>)}</div>
  </main>;
}
