"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowRight, CircleCheck } from "lucide-react";
import type { RoomNow } from "@/app/lib/front-desk-overview-api";
import { roomStatusColor } from "@/app/lib/property-theme";
import type { RoomIndicatorStatus } from "../../settings/property/property-types";
import { createRoomsNowDemo, groupRoomsNow } from "../rooms-now-data";

const isSummaryStatus = (key: RoomIndicatorStatus) => key === "available" || key === "occupied";
const chipClass = "inline-flex min-h-9 min-w-12 items-center justify-center break-all rounded-md border border-line bg-white px-3 py-1 text-center text-xs font-medium text-ink sm:min-h-7";

export function RoomsNowPanel({ rooms, propertyId }: { rooms: RoomNow[] | null; propertyId: string }) {
  const heading = useId();
  const [demoMode, setDemoMode] = useState(false);
  const [demoRooms] = useState(createRoomsNowDemo);
  const shownRooms = demoMode ? demoRooms : rooms;
  const groups = shownRooms === null ? [] : groupRoomsNow(shownRooms);
  const actionGroups = groups.filter(group => !isSummaryStatus(group.key) && group.rooms.length > 0);
  const waiting = actionGroups.reduce((total, group) => total + group.rooms.length, 0);
  const summaryGroups = [
    ...groups.filter(group => isSummaryStatus(group.key)),
    ...groups.filter(group => !isSummaryStatus(group.key) && group.rooms.length === 0)
  ];
  const boardUrl = `/properties/${encodeURIComponent(propertyId)}/housekeeping/board`;

  return <section aria-labelledby={heading} aria-busy={shownRooms === null} className="rounded-xl border border-line bg-white shadow-sm p-4 sm:p-5">
    <header className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h2 id={heading} className="text-base font-semibold text-ink">Room Status</h2>
        {shownRooms !== null ? <span className="text-xs tabular-nums text-slate-500">
          {waiting ? <>{waiting} waiting<span className="hidden sm:inline"> for cleaning </span></> : <>{shownRooms.length} {shownRooms.length === 1 ? "room" : "rooms"}</>}
        </span> : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 sm:min-h-7">
          <input type="checkbox" checked={demoMode} onChange={event => setDemoMode(event.target.checked)} className="h-4 w-4 rounded accent-[var(--property-accent)]" />
          Demo data
        </label>
        <Link href={boardUrl} className="inline-flex min-h-9 items-center gap-1.5 rounded text-xs font-medium text-blue-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 sm:min-h-7">
          Housekeeping Board <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
        </Link>
      </div>
    </header>

    {demoMode ? <p role="status" className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">Demo preview: sample rooms. Summary cards above still show live data. Sample room links are disabled.</p> : null}
    {shownRooms === null ? <p role="status" className="py-5 text-sm text-slate-500">Loading room status…</p> : !shownRooms.length ? <p className="py-3 text-sm text-slate-500">No active rooms to show.</p> : <>
      {waiting ? <div aria-label="Rooms needing attention" className="divide-y divide-line">
        {actionGroups.map(group => <section key={group.key} aria-labelledby={`${heading}-${group.key}`} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3 sm:grid-cols-[8rem_2.25rem_minmax(0,1fr)] sm:gap-x-4">
          <h3 id={`${heading}-${group.key}`} className="flex items-center gap-2 text-sm font-medium text-ink"><StatusDot status={group.key} />{group.label}</h3>
          <span aria-label={`${group.label}: ${group.rooms.length}`} className="text-sm font-semibold tabular-nums text-ink">{group.rooms.length}</span>
          <ul aria-label={`${group.label} rooms`} className="col-span-2 flex min-w-0 flex-wrap gap-2 sm:col-span-1">
            {group.rooms.map(room => <li key={room.id}>
              {demoMode ? <span className={chipClass} aria-label={`Sample room ${room.code}: ${group.label}`}>{room.code}</span> : <Link href={`${boardUrl}?room=${encodeURIComponent(room.code)}`} aria-label={`Room ${room.code}: ${group.label}. Open Housekeeping Board`} className={`${chipClass} hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500`}>{room.code}</Link>}
            </li>)}
          </ul>
        </section>)}
      </div> : <p className="flex items-start gap-2 py-4 text-sm text-ink"><CircleCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" style={{ color: roomStatusColor("available") }} />No rooms waiting for cleaning or repairs</p>}

      <dl aria-label="Room status summary" className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line pt-4 text-xs">
        {summaryGroups.map(group => <div key={group.key} aria-label={`${group.label}: ${group.rooms.length}`} className={`flex items-center gap-1.5 ${isSummaryStatus(group.key) ? "text-slate-600" : "text-slate-500"}`}>
          <dt className="flex items-center gap-1.5"><StatusDot status={group.key} />{group.label}</dt>
          <dd className={`tabular-nums ${group.rooms.length ? "font-medium text-ink" : "text-slate-400"}`}>{group.rooms.length}</dd>
        </div>)}
      </dl>
    </>}
  </section>;
}

function StatusDot({ status }: { status: RoomIndicatorStatus }) {
  return <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: roomStatusColor(status) }} />;
}
