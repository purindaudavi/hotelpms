"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { DashboardAnalytics } from "./analytics/live-dashboard-analytics";
import { DashboardOverview } from "./overview/dashboard-overview";
import { DashboardTravelAgents } from "./travel-agents/live-dashboard-travel-agents";
import { DashboardProps, DashboardTab, dashboardTabs } from "./types";
import { useDashboardData } from "./use-dashboard-data";

export function DashboardPage({ propertyId, setToast }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>("Overview");
  const [demoMode, setDemoMode] = useState(false);
  const { data, ranges, loading, error, refresh, loadRangeData } = useDashboardData({ propertyId, setToast, demoMode });
  const agentData = ranges.travelAgents ?? data;

  return (
    <main className="pms-page min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div aria-label="Dashboard views" className="grid w-full min-w-0 grid-cols-3 rounded-lg bg-slate-100 p-1 sm:inline-flex sm:w-auto">
          {dashboardTabs.map((tab) => (
            <button key={tab} aria-pressed={activeTab === tab} onClick={() => setActiveTab(tab)} className={`min-h-10 min-w-0 rounded-md px-2 py-2 text-xs font-semibold sm:px-4 sm:text-sm ${activeTab === tab ? "bg-white shadow-sm" : "text-slate-500"}`}>
              {tab}
            </button>
          ))}
        </div>
        <div className="grid w-full grid-cols-2 items-center gap-3 sm:flex sm:w-auto sm:flex-wrap">
          <label className={`inline-flex h-10 cursor-pointer items-center justify-center gap-3 rounded-md border px-3 text-sm font-semibold ${demoMode ? "border-amber-300 bg-amber-50 text-amber-800" : "border-line bg-white text-slate-700"}`}>
            <input type="checkbox" checked={demoMode} onChange={(event) => setDemoMode(event.target.checked)} className="h-4 w-4 accent-amber-500" />
            Demo data
          </label>
          <button type="button" disabled={loading && !demoMode} onClick={() => demoMode ? setToast("Demo dashboard regenerated") : void refresh()} className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-line bg-white px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${loading && !demoMode ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      {demoMode ? <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">Demo data is ON. These figures are examples and are not from Cloud.</div> : null}
      {!demoMode && loading && !data ? <DashboardState message="Loading dashboard from Cloud..." /> : null}
      {!demoMode && !loading && error && !data ? <DashboardState message={error} action={<button type="button" onClick={() => void refresh()} className="mt-3 rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white">Try again</button>} /> : null}

      {!demoMode && data && error ? <p role="status" className="text-sm text-amber-700">{error}</p> : null}
      {data ? <>
        <p className="break-words text-xs leading-relaxed text-slate-500">{demoMode ? "Source: Demo data" : `Source: Cloud · Last updated ${new Date(data.generated_at).toLocaleString()}`}</p>
        {activeTab === "Overview" ? <DashboardOverview key={data.property_id} data={data} ranges={ranges} loadRangeData={loadRangeData} /> : null}
        {activeTab === "Analytics" ? <DashboardAnalytics data={data} /> : null}
        {activeTab === "Travel Agents" && agentData ? <DashboardTravelAgents data={agentData.travel_agents} period={agentData.period} onApplyPeriod={(period) => loadRangeData("travelAgents", period)} /> : null}
      </> : null}
    </main>
  );
}

function DashboardState({ message, action }: { message: string; action?: React.ReactNode }) {
  return <section className="grid min-h-64 place-items-center rounded-lg border border-line bg-white shadow-sm p-8 text-center text-slate-600"><div><p>{message}</p>{action}</div></section>;
}
