"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronDown, RefreshCw } from "lucide-react";
import { api, getApiErrorMessage } from "@/app/lib/api";
import { getReservations } from "@/app/lib/bookings-api";
import type { Reservation } from "@/app/data/pms-data";
import { FinanceOverviewCards, type FinanceOverviewRow } from "./components/finance-overview-cards";
import { FinanceOverviewInfo } from "./components/finance-overview-info";
type Props = { propertyId: string; activePath: string };
export function FinanceWorkspacePage({ propertyId, activePath }: Props) {
  const billingMode = activePath.startsWith("reservation/");
  const [rows, setRows] = useState<FinanceOverviewRow[]>([]), [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [selectedCurrency, setSelectedCurrency] = useState("");
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [search, setSearch] = useState(() => decodeURIComponent(activePath.split("/")[2] || ""));
  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      if (billingMode) setReservations(await getReservations(propertyId));
      else {
        const { data } = await api.get<{ currencies: FinanceOverviewRow[]; as_of: string }>("/finance/overview", { params: { property_id: propertyId } });
        setRows(data.currencies);
        setSelectedCurrency(current => data.currencies.some(row => row.currency === current) ? current : data.currencies[0]?.currency || "");
        setLastUpdated(data.as_of && Number.isFinite(new Date(data.as_of).getTime()) ? data.as_of : null);
      }
    } catch (failure) { setError(getApiErrorMessage(failure, "Could not load Finance records.")); setRows([]); setReservations([]); setLastUpdated(null); }
    finally { setLoading(false); }
  }, [billingMode, propertyId]);
  useEffect(() => { void refresh(); }, [refresh]);
  const base = `/properties/${encodeURIComponent(propertyId)}`;
  const visible = reservations.filter(item => [item.id, item.resNo, item.guest, item.room].join(" ").toLowerCase().includes(search.toLowerCase()));
  const currentRow = rows.find(row => row.currency === selectedCurrency) ?? rows[0];
  return <main className="pms-page pms-metric-section"><header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className={`text-3xl ${billingMode ? "font-semibold" : "font-bold"}`}>{billingMode ? "Reservation billing" : "Finance overview"}</h1><p className="mt-2 text-sm text-slate-500">{billingMode ? "Read-only stay details for invoicing and payment follow-up." : "Payments, balances and pending items."}</p></div>{billingMode ? <button disabled={loading} onClick={() => void refresh()} className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-3 text-sm font-semibold disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</button> : null}</header>
    {!billingMode ? <section aria-label="Finance overview controls" className="relative flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {rows.length > 1 ? <label className="inline-flex h-9 items-center gap-2 rounded-control border border-line bg-white pl-3 text-xs text-slate-500">
          <span>Currency</span><span className="relative">
            <select aria-label="Display currency" value={currentRow?.currency || ""} onChange={event => setSelectedCurrency(event.target.value)} className="h-9 appearance-none rounded-none rounded-r-control bg-transparent pl-1 pr-7 text-sm font-medium text-ink focus-ring">
              {rows.map(row => <option key={row.currency} value={row.currency}>{row.currency}</option>)}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
          </span>
        </label> : currentRow ? <span className="inline-flex h-9 items-center gap-2 rounded-md border border-line bg-white px-3 text-xs text-slate-500">Currency <span className="text-sm font-medium text-ink">{currentRow.currency}</span></span> : null}
        <span className="inline-flex h-9 items-center rounded-md border border-line bg-white px-3 text-xs text-slate-600">All dates</span>
        <FinanceOverviewInfo />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {lastUpdated ? <p className="text-xs text-slate-500">Last updated <time dateTime={lastUpdated} title={`${new Date(lastUpdated).toLocaleString()} (${Intl.DateTimeFormat().resolvedOptions().timeZone})`}>{new Date(lastUpdated).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time></p> : null}
        <button type="button" disabled={loading} onClick={() => void refresh()} className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-line bg-white px-3 text-sm font-semibold text-ink hover:bg-slate-50 disabled:opacity-50"><RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</button>
      </div>
    </section> : null}
    {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">{error}</p> : null}{loading ? <p role="status" className="text-sm text-slate-500">Loading Finance records...</p> : null}
    {!billingMode ? <>
      {currentRow ? <section aria-label={`${currentRow.currency} financial records`}><FinanceOverviewCards row={currentRow} /></section> : null}
      {!loading && !error && !rows.length ? <p className="rounded-xl border border-line bg-white shadow-sm p-6 text-slate-500">No financial records yet.</p> : null}
      <nav aria-label="Finance quick access" className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-3">
        <span className="text-xs font-medium text-slate-500">Quick access</span>
        {[["Invoices & payments", "financials/invoices"], ["Payables", "financials/payables"], ["Receivables", "financials/receivables"], ["Financial reports", "reports"]].map(([label, path]) => <Link key={path} href={`${base}/${path}`} className="inline-flex min-h-9 items-center rounded text-sm font-medium text-ink hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">{label}</Link>)}
      </nav>
    </> : null}
    {billingMode ? <><label className="block max-w-xl text-sm font-semibold">Search reservation, guest or room<input aria-label="Search billing reservations" value={search} onChange={event => setSearch(event.target.value)} className="mt-2 w-full rounded-lg border border-line bg-white p-3" /></label><div className="overflow-x-auto rounded-xl border border-line bg-white shadow-sm"><table className="w-full text-left text-sm"><thead><tr className="border-b border-line">{["Reservation", "Guest", "Rooms", "Check-in", "Check-out", "Status", "Billing"].map(label => <th key={label} className="whitespace-nowrap px-4 py-3">{label}</th>)}</tr></thead><tbody>{visible.map(item => <tr key={item.id} className="border-b border-line last:border-0"><td className="px-4 py-4">{item.resNo}</td><td className="px-4 py-4">{item.guest}</td><td className="px-4 py-4">{item.room || "Unassigned"}</td><td className="whitespace-nowrap px-4 py-4">{item.checkIn}</td><td className="whitespace-nowrap px-4 py-4">{item.checkOut}</td><td className="whitespace-nowrap px-4 py-4">{item.status}</td><td className="px-4 py-4"><Link className="whitespace-nowrap font-semibold text-blue-600" href={`${base}/financials/invoices`}>Invoices & payments</Link></td></tr>)}</tbody></table>{!loading && !visible.length ? <p className="p-6 text-slate-500">No matching billing reservations.</p> : null}</div></> : null}
  </main>;
}
