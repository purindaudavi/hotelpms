"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, AlertTriangle, RefreshCw, Play, Download, ShieldCheck } from "lucide-react";
import { api, getApiErrorMessage } from "@/app/lib/api";

type Totals = { currency: string; amount: number }[];
type Issue = { id: string; group: string; title: string; detail: string; severity: string; link: string; can_override: boolean; context_hash: string; overridden: boolean; override?: { reason: string; approved_by: Actor } };
type Actor = { user_id?: string; name?: string; email?: string };
type ReceiptGroup = { key: string; currency: string; method: string; expected: number; count: number; verification?: { actual: number; note: string } };
type Snapshot = { timezone: string; receipt_totals: Totals; charge_totals: Totals; outflow_totals: Totals; balance_totals: Totals; returned_totals: Totals; payment_fingerprint: string; receipt_groups: ReceiptGroup[];
  exceptions: Issue[]; blockers: Issue[]; rooms: { room: string; housekeeping_status: string }[]; receipts: { id: string; invoice_no: string; amount: number; currency: string; payment_method: string; reference: string }[]; legacy_posting: boolean };
type Audit = { _id: string; business_date: string; status: "open" | "closed"; legacy: boolean; version: number; snapshot: Snapshot; next_business_date: string; close_note: string; closed_by?: Actor; closed_at?: string;
  permissions: { run: boolean; verify: boolean; override: boolean }; reports: { report_run_id: string; title: string }[]; finance_review_status: string; finance_review_note: string; finance_reviewed_by?: Actor; finance_reviewed_at?: string;
  finance_review_history: { status: string; note: string; actor: Actor; at: string }[] };
type History = Pick<Audit, "_id" | "business_date" | "closed_by" | "closed_at" | "finance_review_status">;
type Report = { title: string; rows?: Record<string, unknown>[]; limitations: string[] };
const pretty = (v: string) => (v || "").replaceAll("_", " ").replace(/^./, s => s.toUpperCase());
const money = (n: number, c: string) => `${c} ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const stamp = (s?: string) => s ? new Date(s).toLocaleString() : "";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";
const input = "min-w-0 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm";
const actor = (a?: Actor) => a?.name || a?.email || "System";

export function NightAuditPage({ propertyId }: { propertyId: string; setToast?: (s: string) => void }) {
  const [selected, setSelected] = useState(""), [audit, setAudit] = useState<Audit | null>(null), [history, setHistory] = useState<History[]>([]);
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false), [note, setNote] = useState(""), [report, setReport] = useState<Report | null>(null);
  const summaryHeading = useRef<HTMLHeadingElement>(null);
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const [a, h] = await Promise.all([api.get<{ night_audit: Audit }>(selected ? `/night-audit/${selected}` : "/night-audit/current", { params: { property_id: propertyId }, signal }), api.get<{ night_audits: History[] }>("/night-audit/history", { params: { property_id: propertyId }, signal })]);
      if (!signal?.aborted) { setAudit(a.data.night_audit); setHistory(h.data.night_audits); setError(""); }
    } catch (e) { if (!signal?.aborted) { setAudit(null); setError(getApiErrorMessage(e, "Could not load Night Audit. Refresh to retry.")); } }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [propertyId, selected]);
  useEffect(() => { const c = new AbortController(); setAudit(null); setConfirmed(false); setNote(""); setReport(null); setNotice(""); void load(c.signal); return () => c.abort(); }, [load]);
  const change = async (path: string, body: object, message: string) => {
    if (busy || !audit) return; setBusy(true); setError(""); setNotice("");
    try {
      const r = await api.post<{ night_audit: Audit; outcome?: string }>(path, { property_id: propertyId, audit_id: audit._id, ...body });
      setAudit(r.data.night_audit); setNotice(r.data.outcome === "blocked" ? "The day is still open. Resolve the items below, then run again." : message);
      setHistory((await api.get<{ night_audits: History[] }>("/night-audit/history", { params: { property_id: propertyId } })).data.night_audits);
      setConfirmed(false);
    } catch (e) { setError(getApiErrorMessage(e, "The action could not finish. Refresh to confirm the day status before retrying.")); }
    finally { setBusy(false); }
  };
  const showAuditSummary = useCallback(() => {
    summaryHeading.current?.focus({ preventScroll: true });
    summaryHeading.current?.scrollIntoView({ block: "start" });
  }, []);
  const auditId = audit?._id;
  useEffect(() => {
    if (selected && auditId === selected) showAuditSummary();
  }, [selected, auditId, showAuditSummary]);
  const openReport = async (id: string) => { if (!audit || busy) return; setBusy(true); try { setReport((await api.get<{ report: Report }>(`/night-audit/${audit._id}/reports/${id}`, { params: { property_id: propertyId } })).data.report); } catch (e) { setError(getApiErrorMessage(e, "Could not open the saved report.")); } finally { setBusy(false); } };
  const s = audit?.snapshot, closed = audit?.status === "closed";
  return <main className="pms-page settings-appearance min-w-0 pms-card-stack text-ink">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-3xl font-bold">Night Audit</h1><p className="mt-2 text-sm text-slate-500">Check the day. Resolve exceptions. Close once. Verify later.</p></div><button className={button} disabled={busy || loading} onClick={() => void load()}><RefreshCw size={16} className={loading ? "animate-spin" : ""} />Refresh</button></header>
    {error && <p role="alert" className="rounded-xl border border-red-300 p-4 text-sm text-red-600">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-blue-300 p-4 text-sm text-blue-600">{notice}</p>}
    {!audit ? <p className="rounded-xl border border-line bg-white shadow-sm p-8 text-slate-500">{loading ? "Loading the audit day…" : "No audit loaded. Use Refresh to try again."}</p> : <>
      <section className="rounded-2xl border border-line bg-white shadow-sm p-5 lg:p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            {!closed && <p className="text-sm text-slate-500">Business date</p>}
            <h2 ref={summaryHeading} tabIndex={-1} className="mt-1 scroll-mt-24 text-3xl font-bold">
              {closed ? "Audit for " : ""}<time dateTime={audit.business_date}>{audit.business_date}</time>
            </h2>
            <p className="mt-2 flex items-center gap-2 text-sm font-semibold">
              {closed ? <CheckCircle2 size={17} className="text-emerald-600" /> : <Play size={17} className="text-blue-600" />}
              {closed ? "Day closed" : "Still open"}
              {!closed && <span className="font-normal text-slate-500">? Started by staff ? No scheduled automatic close</span>}
            </p>
            {closed && <p className="mt-1 text-sm text-slate-500">Closed by {actor(audit.closed_by)}{audit.closed_at && <> ? <time dateTime={audit.closed_at}>{stamp(audit.closed_at)}</time></>}</p>}
          </div>
          <div className="max-w-lg text-sm text-slate-500">
            {closed ? <>
              <p className="font-semibold text-ink">{pretty(audit.finance_review_status || "pending_review")}</p>
              {audit.finance_reviewed_by && <p className="mt-1">{actor(audit.finance_reviewed_by)}{audit.finance_reviewed_at && <> ? <time dateTime={audit.finance_reviewed_at}>{stamp(audit.finance_reviewed_at)}</time></>}</p>}
              {audit.next_business_date && <p className="mt-2">Next business date <time dateTime={audit.next_business_date}>{audit.next_business_date}</time></p>}
              <button className={button + " mt-3"} disabled={busy || loading} onClick={() => { if (selected) setSelected(""); else void load(); }}>Open current day</button>
            </> : <>
              <p>One run checks reservations and receipts, records existing invoiced stay charges, saves six reports and advances the date.</p>
              <p className="mt-2">No-show decisions stay with staff. A failed run leaves the day open and can be retried safely.</p>
            </>}
          </div>
        </div>
        {audit.legacy && <p className="mt-4 rounded-lg border border-amber-300 p-3 text-sm text-amber-600">Historical audit from the previous workflow. Its original figures are preserved; new payment checks and charge calculations are not reconstructed.</p>}
      </section>
      {closed && <section className="rounded-2xl border border-line bg-white shadow-sm p-5"><h2 className="text-lg font-semibold">Saved reports</h2><p className="mt-2 text-sm text-slate-500">These reports are frozen at close. Later booking/payment changes do not rewrite them.</p><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{audit.reports.map(r => <button key={r.report_run_id} className={`${button} justify-start text-left`} disabled={busy} onClick={() => void openReport(r.report_run_id)}>{r.title}</button>)}</div>{audit.close_note && <p className="mt-4 whitespace-pre-wrap text-sm"><b>Handover:</b> {audit.close_note}</p>}</section>}
      {report && <ReportPanel report={report} onClose={() => setReport(null)} />}
      {closed && <Review key={`${audit._id}:${audit.version}`} audit={audit} busy={busy} onSave={(status, reviewNote) => change(`/night-audit/${audit._id}/finance-review`, { status, note: reviewNote, version: audit.version, confirmed: true }, "Verification saved. The closed day and its reports were not changed.")} />}
      {!audit.legacy && s && <>
        <div className="grid pms-card-grid md:grid-cols-3"><Metric title="Payments received that day" totals={s.receipt_totals} detail="Actual receipt dates, separated by currency. Not the value of confirmed bookings." /><Metric title="Billed stay charges for this day" totals={s.charge_totals} detail="Room and meal charges including tax, less apportioned credits. Already on guest invoices; no second charge or cash entry." /><section className="rounded-2xl border border-line bg-white shadow-sm p-5"><p className="text-sm text-slate-500">Needs attention</p><p className={`mt-2 text-3xl font-bold ${s.blockers.length ? "text-orange-600" : "text-emerald-600"}`}>{s.blockers.length}</p><p className="mt-2 text-xs text-slate-500">{closed ? "Unresolved blockers at close" : "Resolve blockers before closing. Owner/Admin alone can approve eligible exceptions."}</p></section></div>
        <section className="rounded-2xl border border-line bg-white shadow-sm p-5"><div className="flex items-center gap-2"><AlertTriangle size={18} className={s.blockers.length ? "text-orange-600" : "text-emerald-600"} /><h2 className="text-lg font-semibold">Checks and exceptions</h2></div>
          {!s.exceptions.length ? <p className="mt-4 text-sm text-emerald-600">No exceptions found in reservations, housekeeping or receipt checks.</p> : <div className="mt-4 divide-y divide-slate-200">{s.exceptions.map(i => <IssueCard key={i.id} issue={i} propertyId={propertyId} owner={audit.permissions.override && !closed} busy={busy} onOverride={reason => change("/night-audit/current/override", { exception_id: i.id, context_hash: i.context_hash, reason }, "Exception approved. The underlying reservation/room status was not changed.")} />)}</div>}
          <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold text-blue-600">What this run checks</summary><ul className="mt-3 list-disc space-y-2 pl-5 text-slate-500"><li>Arrivals needing a decision and due checkouts still in-house.</li><li>Existing accommodation invoices, including day-use and tax.</li><li>Receipts posted on this date and saved external verification.</li><li>Dirty/in-progress rooms and maintenance warnings.</li><li>Six saved reports before the date changes. OTA reconciliation is not connected.</li></ul></details>
        </section>
        <section className="rounded-2xl border border-line bg-white shadow-sm p-5"><h2 className="text-lg font-semibold">Payment checks</h2><p className="mt-2 text-sm text-slate-500">Compare receipts with cash received, successful card-terminal transactions or bank evidence. This checks receipt amounts, not the closing bank/drawer balance. No card numbers or bank login details.</p>
          <Receipts key={`${audit._id}:${s.payment_fingerprint}`} groups={s.receipt_groups} canEdit={audit.permissions.run && !closed} busy={busy} onSave={entries => change("/night-audit/current/reconciliation", { fingerprint: s.payment_fingerprint, entries }, "Receipt checks saved. Differences remain blockers until resolved or approved by Owner/Admin.")} />
          <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold text-blue-600">View the receipts being checked ({s.receipts.length})</summary><div className="mt-3 max-h-80 overflow-auto"><table className="w-full min-w-[620px] text-left"><thead><tr>{["Invoice", "Method", "Payment reference", "Amount"].map(v => <th className="p-2 text-xs text-slate-500" key={v}>{v}</th>)}</tr></thead><tbody>{s.receipts.map(p => <tr key={p.id} className="border-t border-line"><td className="p-2">{p.invoice_no || "Reservation payment"}</td><td className="p-2">{pretty(p.payment_method)}</td><td className="p-2">{p.reference || "Not recorded"}</td><td className="whitespace-nowrap p-2">{money(p.amount, p.currency)}</td></tr>)}</tbody></table></div></details>
          <div className="mt-5 grid gap-3 md:grid-cols-3"><SmallTotals title="Recorded payments out" totals={s.outflow_totals} /><SmallTotals title="Unused advances returned" totals={s.returned_totals} /><SmallTotals title="Unpaid guest invoices · all dates" totals={s.balance_totals} /></div><p className="mt-3 text-xs text-slate-500">Unpaid invoices include future bookings and checked-out guests. They are not today's cash receipts. An unpaid balance alone does not stop the audit.</p>
        </section>
      </>}
      {!closed && audit.permissions.run && <section className="space-y-4 rounded-2xl border border-line bg-white shadow-sm p-5"><h2 className="text-lg font-semibold">Close this business day</h2><label className="grid gap-2 text-sm">Handover note (optional)<textarea className={input} rows={2} maxLength={3000} value={note} disabled={busy} onChange={e => setNote(e.target.value)} placeholder="Anything the next shift should know" /></label><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />I am ready to close {audit.business_date}. The next business date will open if all checks pass.</label><button className={primary} disabled={busy || loading || !confirmed} onClick={() => void change("/night-audit/current/run", { confirmed, close_note: note }, "Audit completed. Reports saved and the next business day is open.")}><Play size={16} />{busy ? "Working…" : "Run Night Audit"}</button><p className="text-xs text-slate-500">Unresolved blockers stop the run before closing. Charges and reports are saved together; retrying cannot bill guests twice.</p></section>}
    </>}
    <section className="rounded-2xl border border-line bg-white shadow-sm p-5">
      <h2 className="text-lg font-semibold">Completed days</h2>
      <p className="mt-2 text-sm text-slate-500">Open a previous day to inspect reports and verify it. The latest 100 closes are shown.</p>
      <div className="mt-4 max-h-96 overflow-auto">
        {history.length ? history.map(day => {
          const reviewStatus = day.finance_review_status || "pending_review";
          const pending = reviewStatus === "pending_review";
          const pillColor = pending
            ? "night-audit-pending-pill"
            : reviewStatus === "flagged" ? "border-rose-200 bg-rose-100 text-rose-700 dark:border-rose-900" : "";
          const selectedDay = audit?._id === day._id;
          const rowColor = pending
            ? "night-audit-pending-row"
            : selectedDay ? "border-l-transparent bg-blue-50 text-blue-700" : "border-l-transparent";
          return (
            <button
              type="button"
              disabled={busy}
              key={day._id}
              onClick={() => day._id === selected ? showAuditSummary() : setSelected(day._id)}
              aria-current={selectedDay ? "true" : undefined}
              className={`flex w-full flex-wrap items-center gap-x-3 gap-y-2 border-b border-l-4 border-line p-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 ${rowColor} ${pending && selectedDay ? "ring-1 ring-inset ring-blue-500" : ""}`}
            >
              <span className="whitespace-nowrap font-bold">{day.business_date}</span>
              <span className={pillColor ? `whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-bold ${pillColor}` : "text-slate-500"}>
                {pretty(reviewStatus)}
              </span>
              <span className="text-slate-500">{actor(day.closed_by)}</span>
            </button>
          );
        }) : <p className="py-4 text-sm text-slate-500">No completed audits yet.</p>}
      </div>
    </section>
  </main>;
}

function Metric({ title, totals, detail }: { title: string; totals: Totals; detail: string }) { return <section className="rounded-2xl border border-line bg-white shadow-sm p-5"><p className="text-sm text-slate-500">{title}</p><div className="mt-2 space-y-1">{totals.length ? totals.map(t => <p className="text-2xl font-bold" key={t.currency}>{money(t.amount, t.currency)}</p>) : <p className="text-2xl font-bold">0.00</p>}</div><p className="mt-3 text-xs leading-5 text-slate-500">{detail}</p></section>; }
function SmallTotals({ title, totals }: { title: string; totals: Totals }) { return <div className="rounded-xl border border-line p-3 text-sm"><p className="text-xs text-slate-500">{title}</p>{totals.length ? totals.map(t => <p className="mt-1 font-semibold" key={t.currency}>{money(t.amount, t.currency)}</p>) : <p className="mt-1">0.00</p>}</div>; }
function IssueCard({ issue: i, propertyId, owner, busy, onOverride }: { issue: Issue; propertyId: string; owner: boolean; busy: boolean; onOverride: (reason: string) => Promise<void> }) {
  const [open, setOpen] = useState(false), [reason, setReason] = useState("");
  return <div className="py-4"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold">{i.title}</h3><span className={`text-xs font-semibold ${i.overridden ? "text-blue-600" : "text-orange-600"}`}>{i.overridden ? "Exception approved" : i.severity === "blocker" ? "Needs a fix" : "Warning"}</span></div><p className="mt-2 text-sm text-slate-500">{i.detail}</p>{i.overridden && <p className="mt-2 text-sm">Approved by {actor(i.override?.approved_by)}: {i.override?.reason}</p>}<div className="mt-3 flex flex-wrap gap-4 text-sm">{i.link && <Link className="font-semibold text-blue-600" href={`/properties/${propertyId}/${i.link}`}>Open relevant page</Link>}{owner && i.can_override && !i.overridden && i.severity === "blocker" && <button disabled={busy} className="font-semibold text-blue-600" onClick={() => setOpen(!open)}>Approve exception</button>}</div>{open && !i.overridden && <form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); void onOverride(reason); }}><label className="grid gap-2 text-sm">Why can the day close with this issue?<textarea required minLength={10} maxLength={1000} rows={2} className={input} value={reason} disabled={busy} onChange={e => setReason(e.target.value)} /></label><button disabled={busy || reason.trim().length < 10} className={button}>Save Owner/Admin exception</button></form>}</div>;
}
function Receipts({ groups, canEdit, busy, onSave }: { groups: ReceiptGroup[]; canEdit: boolean; busy: boolean; onSave: (entries: { key: string; actual: number; note: string; confirmed: boolean }[]) => Promise<void> }) {
  const [entries, setEntries] = useState(groups.map(g => ({ key: g.key, actual: g.verification ? String(g.verification.actual) : "", note: g.verification?.note || "", confirmed: Boolean(g.verification) })));
  const update = (index: number, field: string, value: string | boolean) => setEntries(items => items.map((e, i) => i === index ? { ...e, [field]: value } : e));
  if (!groups.length) return <p className="mt-4 text-sm text-emerald-600">No guest payments were received on this date. No receipt check is required.</p>;
  return <form className="mt-4 space-y-4" onSubmit={e => { e.preventDefault(); void onSave(entries.map(v => ({ ...v, actual: Number(v.actual) }))); }}>{groups.map((g, index) => <div key={g.key} className="rounded-xl border border-line p-4"><div className="flex flex-wrap justify-between gap-3"><h3 className="font-semibold">{pretty(g.method)} · {g.currency}</h3><p className="text-sm">PMS receipts: <b>{money(g.expected, g.currency)}</b> · {g.count} payment(s)</p></div><div className="mt-3 grid gap-3 md:grid-cols-2"><label className="grid gap-2 text-sm">Actual receipts verified<input type="number" required min="0" step="0.01" className={input} disabled={busy || !canEdit} value={entries[index].actual} onChange={e => update(index, "actual", e.target.value)} placeholder="Amount checked against external evidence" /></label><label className="grid gap-2 text-sm">Note / evidence reference<textarea rows={1} maxLength={1000} className={input} disabled={busy || !canEdit} value={entries[index].note} onChange={e => update(index, "note", e.target.value)} placeholder="Terminal batch / bank reference; explain a difference" /></label></div>{entries[index].actual !== "" && <p className={`mt-3 text-sm font-semibold ${Number(entries[index].actual) === g.expected ? "text-emerald-600" : "text-orange-600"}`}>Difference: {money(Number(entries[index].actual) - g.expected, g.currency)}</p>}<label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" required disabled={busy || !canEdit} checked={entries[index].confirmed} onChange={e => update(index, "confirmed", e.target.checked)} />I compared these receipts with actual cash received / successful card-terminal records / bank evidence.</label></div>)}{canEdit && <button className={button} disabled={busy || entries.some(e => !e.confirmed || e.actual === "")}>Save receipt checks</button>}</form>;
}
function Review({ audit, busy, onSave }: { audit: Audit; busy: boolean; onSave: (status: string, note: string) => Promise<void> }) {
  const latestStatus = audit.finance_review_status || "pending_review";
  const followUp = latestStatus === "reviewed" || latestStatus === "flagged";
  const defaultOutcome = latestStatus === "flagged" ? "flagged" : "reviewed";
  const [formOpen, setFormOpen] = useState(false);
  const [status, setStatus] = useState(defaultOutcome), [note, setNote] = useState(""), [confirmed, setConfirmed] = useState(false);
  const needsReason = followUp || status === "flagged";
  const canSave = !busy && confirmed && (!needsReason || note.trim().length >= 5);

  return <section className="rounded-2xl border border-line bg-white shadow-sm p-5">
    <h2 className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck size={19} />Verification</h2>
    <p className="mt-2 text-sm text-slate-500">Audit business date <time dateTime={audit.business_date} className="font-semibold text-ink">{audit.business_date}</time></p>
    <p className={"mt-3 font-semibold " + (latestStatus === "flagged" ? "text-rose-700" : "")}>{pretty(latestStatus)}</p>
    {audit.finance_reviewed_by && <p className="mt-1 text-sm text-slate-500">
      {actor(audit.finance_reviewed_by)}{audit.finance_reviewed_at && <> ? <time dateTime={audit.finance_reviewed_at}>{stamp(audit.finance_reviewed_at)}</time></>}
      {audit.finance_reviewed_by.user_id && audit.finance_reviewed_by.user_id === audit.closed_by?.user_id && " ? Also ran this audit"}
    </p>}
    {audit.finance_review_note && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{audit.finance_review_note}</p>}
    {audit.permissions.verify && <>
      {!formOpen && <button type="button" className={primary + " mt-4"} disabled={busy} onClick={() => setFormOpen(true)}>{followUp ? "Review again" : "Verify audit"}</button>}
      {formOpen && <form className="mt-4 space-y-3" onSubmit={e => { e.preventDefault(); if (canSave) void onSave(status, note.trim()); }}>
        <label className="grid gap-2 text-sm">Outcome
          <select autoFocus value={status} disabled={busy} className={input} onChange={e => setStatus(e.target.value)}>
            <option value="reviewed">Reviewed ? checked and accepted</option>
            <option value="flagged">Flagged ? needs investigation</option>
          </select>
        </label>
        <label className="grid gap-2 text-sm">{followUp ? "Reason for reviewing again (required)" : status === "flagged" ? "Reason for flagging (required)" : "Review note (optional)"}
          <textarea maxLength={3000} required={needsReason} minLength={needsReason ? 5 : undefined} className={input} value={note} disabled={busy} onChange={e => setNote(e.target.value)} />
          {needsReason && <span className="text-xs text-slate-500">Enter at least 5 characters.</span>}
        </label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" required disabled={busy} checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />I reviewed the saved reports and supporting payment evidence.</label>
        <div className="flex flex-wrap gap-2">
          <button className={primary} disabled={!canSave}>Save verification</button>
          <button type="button" className={button} disabled={busy} onClick={() => { setFormOpen(false); setStatus(defaultOutcome); setNote(""); setConfirmed(false); }}>Cancel</button>
        </div>
      </form>}
    </>}
    {audit.finance_review_history?.length > 0 && <details className="mt-4 text-sm">
      <summary className="cursor-pointer text-blue-600">Verification history</summary>
      {audit.finance_review_history.map((r, i) => <div className="mt-3 border-t border-line pt-3" key={i}>
        <p><b>{pretty(r.status)}</b> ? {actor(r.actor)} ? <time dateTime={r.at}>{stamp(r.at)}</time></p>
        {r.note && <p className="mt-1 whitespace-pre-wrap break-words">{r.note}</p>}
      </div>)}
    </details>}
  </section>;
}
function ReportPanel({ report, onClose }: { report: Report; onClose: () => void }) {
  const rows = report.rows || [], columns = rows.length ? Object.keys(rows[0]).filter(k => !k.endsWith("_id") && k !== "id" && k !== "actor") : [];
  const value = (v: unknown) => {
    if (v === undefined || v === null) return "";
    if (Array.isArray(v) && v.every(t => t && typeof t.currency === "string" && typeof t.amount === "number")) return v.map(t => money(t.amount, t.currency)).join(" / ");
    return typeof v === "object" ? JSON.stringify(v) : String(v);
  };
  const download = () => { const cell = (v: unknown) => { let s = value(v); if (/^[\s]*[=+@-]/.test(s)) s = "'" + s; return `"${s.replaceAll('"', '""')}"`; }; const csv = "\uFEFF" + [columns, ...rows.map(r => columns.map(c => r[c]))].map(r => r.map(cell).join(",")).join("\r\n"); const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })), a = document.createElement("a"); a.href = url; a.download = `${report.title.replaceAll(" ", "-")}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  return <section className="min-w-0 rounded-2xl border border-line bg-white shadow-sm p-5"><div className="flex flex-wrap justify-between gap-3"><h2 className="text-lg font-semibold">{report.title}</h2><div className="flex gap-2"><button className={button} onClick={download} disabled={!rows.length}><Download size={16} />Export CSV</button><button className={button} onClick={onClose}>Close report</button></div></div><div className="mt-4 max-h-96 overflow-auto">{rows.length ? <table className="w-full min-w-max text-left text-xs"><thead><tr>{columns.map(c => <th key={c} className="p-2">{pretty(c)}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line">{columns.map(c => <td key={c} className="max-w-sm whitespace-pre-wrap p-2">{value(r[c])}</td>)}</tr>)}</tbody></table> : <p className="text-sm text-slate-500">No saved rows. Historical reports may contain summary metadata only.</p>}</div></section>;
}
