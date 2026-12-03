"use client";

import { useEffect, useId, useRef, useState } from "react";
import { DoorOpen, LogIn, LogOut, Sparkles } from "lucide-react";
import type { FrontDeskOverview } from "@/app/lib/front-desk-overview-api";
import { roomStatusColor } from "@/app/lib/property-theme";
import type { RoomIndicatorStatus } from "../../settings/property/property-types";
import { DashboardMetricCard } from "../../dashboard/components/dashboard-controls";
import { MetricProgress } from "../../dashboard/components/dashboard-metric-details";

const unit = (count: number, singular: string, plural = singular + "s") => `${count} ${count === 1 ? singular : plural}`;

export function FrontDeskOverviewCards({ overview }: { overview: FrontDeskOverview | null }) {
  const arrivals = overview?.arrivals, checkouts = overview?.checkouts, inHouse = overview?.in_house, rooms = overview?.rooms_ready;
  return <dl aria-label="Front Desk daily overview" aria-busy={!overview} className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
    <DashboardMetricCard title="Arrivals" icon={<LogIn />} value={arrivals ? <>{arrivals.completed}<Suffix>of {arrivals.total} checked in</Suffix></> : "—"}>
      {arrivals ? <><MetricProgress value={arrivals.completed} total={Math.max(arrivals.total, 1)} />{unit(arrivals.guests, "guest")}</> : "Loading arrivals…"}
    </DashboardMetricCard>
    <DashboardMetricCard title="Checkouts today" icon={<LogOut />} value={checkouts ? <>{checkouts.completed}<Suffix>of {checkouts.total} checked out</Suffix></> : "—"}>
      {checkouts ? <><MetricProgress value={checkouts.completed} total={Math.max(checkouts.total, 1)} />
        <span title={checkouts.deadline ? `Property checkout deadline${overview?.timezone ? ` (${overview.timezone})` : ""}` : undefined}>{[checkouts.deadline ? `By ${checkouts.deadline}` : "Checkout time not set", unit(checkouts.unpaid_bills, "unpaid bill")].join(" · ")}</span>
      </> : "Loading checkouts…"}
    </DashboardMetricCard>
    <DashboardMetricCard title="In-house" icon={<DoorOpen />} value={inHouse ? <>{inHouse.rooms}<Suffix>of {inHouse.total} rooms occupied</Suffix></> : "—"}>
      {inHouse ? <><MetricProgress value={inHouse.rooms} total={Math.max(inHouse.total, 1)} />{unit(inHouse.guests, "guest")} in the hotel now</> : "Loading in-house guests…"}
    </DashboardMetricCard>
    <DashboardMetricCard title="Rooms ready" icon={<Sparkles />} value={rooms ? <>{rooms.ready}<Suffix>of {rooms.total} rooms ready for arrival</Suffix></> : "—"}>
      {rooms ? <><MetricProgress value={rooms.ready} total={Math.max(rooms.total, 1)} /><RoomReadinessCounts rooms={rooms} /></> : "Loading room readiness…"}
    </DashboardMetricCard>
  </dl>;
}

function Suffix({ children }: { children: React.ReactNode }) {
  return <span className="ml-1.5 text-xs font-normal tracking-normal text-slate-500">{children}</span>;
}

function RoomReadinessCounts({ rooms }: { rooms: FrontDeskOverview["rooms_ready"] }) {
  const [open, setOpen] = useState(false), id = useId(), container = useRef<HTMLDivElement>(null);
  const items: { key: RoomIndicatorStatus; count: number; label: string }[] = [
    { key: "dirty", count: rooms.dirty, label: "dirty" },
    { key: "out_of_order", count: rooms.out_of_order, label: "out of order" },
    { key: "in_progress", count: rooms.cleaning, label: "being cleaned" },
    { key: "maintenance", count: rooms.maintenance, label: "under maintenance" }
  ];
  const pending = items.filter(item => item.count > 0);
  const readinessDetail = (item: { key: RoomIndicatorStatus; count: number; label: string }) => `${unit(item.count, "room")} ${item.label}`;
  const description = pending.map(readinessDetail).join(", ") || "No rooms waiting for cleaning or repairs";
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!container.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return <div ref={container} className="relative flex min-h-4 justify-end" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onKeyDown={event => { if (event.key === "Escape") setOpen(false); }}>
    <button type="button" aria-label={`Room readiness details: ${description}`} aria-describedby={open ? id : undefined} aria-expanded={open}
      onClick={() => setOpen(true)} onFocus={() => setOpen(true)} onBlur={event => { if (!event.currentTarget.parentElement?.contains(event.relatedTarget as Node)) setOpen(false); }}
      className="inline-flex min-h-4 items-center gap-1.5 rounded font-medium tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">
      {pending.length ? pending.map((item, index) => <span key={item.key} className="inline-flex items-center gap-1.5">
        {index > 0 ? <span aria-hidden="true" className="text-slate-400">·</span> : null}
        <span style={{ color: roomStatusColor(item.key) }}>{item.count}</span>
      </span>) : <span className="text-slate-500">All clear</span>}
    </button>
    {open ? <div id={id} role="tooltip" className="absolute right-0 top-full z-30 mt-2 w-60 max-w-[calc(100vw-3rem)] rounded-xl border border-line bg-white px-4 py-3 text-sm text-slate-600 shadow-lg">
      
      <div className="space-y-1 tabular-nums">
        {pending.length ? pending.map(item => <p key={item.key} className="flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: roomStatusColor(item.key) }} /><span>{readinessDetail(item)}</span></p>) : <p>{description}</p>}
      </div>
    </div> : null}
  </div>;
}
