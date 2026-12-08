"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { OpeningBalanceForm } from "./opening-balance-form";
import { useSearchParams } from "next/navigation";
import { loadCurrentSessionUser } from "@/app/lib/current-user";
import { api, getApiErrorMessage } from "@/app/lib/api";
import { usePropertyAccess } from "@/app/components/property-access-gate";
import { Sheet, Field, fieldClass, primaryClass } from "./financials2/financials2-actions";
import { money, pretty } from "./financials2/financials2-data";

type Actor = { name: string };
type Receipt = { _id: string; name: string; size: number };
type SpendingReport = { amount_spent: number; unused_amount: number; note?: string; receipt_id?: string; submitted_by: Actor; submitted_at: string };
type Request = { _id: string; requester_id: string; request_no: string; requester: Actor; requester_role: string; amount: number; currency: string; purpose: string; kind: "advance" | "expense"; status: string; version: number; created_at: string; approved_by?: Actor; paid_by?: Actor; paid_at?: string; payment_method?: string; payment_method_details?: string; payment_reference?: string; settled_at?: string; actual_spent?: number; returned_amount?: number; spending_report?: SpendingReport; receipts: Receipt[]; history: { action: string; actor: Actor; note: string; at: string }[] };
type Balance = { currency: string; received: number; paid_out: number; balance: number; opening_balance?: number; opening_set_at?: string; opening_set_by?: string };
const now = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const date = (s: string) => new Date(s).toLocaleString();
function Badge({ status }: { status: string }) { return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${status === "paid" ? "bg-emerald-100 text-emerald-800" : status === "approved" ? "bg-blue-100 text-blue-800" : ["cancelled", "rejected"].includes(status) ? "bg-red-100 text-red-700" : "bg-orange-100 text-orange-800"}`}>{pretty(status)}</span>; }

export function RecordedFundsCard({ propertyId, refreshKey }: { propertyId: string; refreshKey?: string }) {
  const [balances, setBalances] = useState<Balance[]>([]), [error, setError] = useState("");
  useEffect(() => { const controller = new AbortController(); api.get("/money-requests/funds", { params: { property_id: propertyId }, signal: controller.signal }).then(r => { setBalances(r.data.balances); setError(""); }).catch(e => { if (!controller.signal.aborted) setError(getApiErrorMessage(e)); }); return () => controller.abort(); }, [propertyId, refreshKey]);
  return <section className="rounded-2xl border border-line bg-white shadow-sm p-5"><div className="flex flex-wrap justify-between gap-3"><h2 className="font-semibold">Recorded funds balance</h2><Link href={`/properties/${propertyId}/money-requests`} className="text-sm font-semibold text-blue-600">Review money requests</Link></div><p className="mt-2 text-xs text-slate-500">All recorded dates · Opening funds plus received payments and returned advances, less completed payments out. Unpaid bookings are excluded. Check your actual bank/cash balance before paying.</p>{error ? <p role="alert" className="mt-3 text-sm text-red-600">{error}</p> : <div className="mt-3 flex flex-wrap gap-4">{balances.length ? balances.map(b => <p key={b.currency} className={`text-2xl font-bold ${b.balance < 0 ? "text-red-600" : "text-emerald-600"}`}>{money(b.balance, b.currency)}</p>) : <p className="text-sm text-slate-500">No recorded cash movements yet.</p>}</div>}</section>;
}

export function MoneyRequestsPage({ propertyId, setToast }: { propertyId: string; setToast: (s: string) => void }) {
  const access = usePropertyAccess(), owner = access.role === "owner", manager = owner || access.role === "administrator";
  const [items, setItems] = useState<Request[]>([]), [balances, setBalances] = useState<Balance[]>([]), [selected, setSelected] = useState<Request | null>(null);
  const [page, setPage] = useState(1), [pages, setPages] = useState(1), [status, setStatus] = useState("all");
  const [error, setError] = useState(""), [loading, setLoading] = useState(false), [create, setCreate] = useState(false), [opening, setOpening] = useState(false);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const [list, funds] = await Promise.all([api.get("/money-requests", { params: { property_id: propertyId, page, status }, signal }), manager ? api.get("/money-requests/funds", { params: { property_id: propertyId }, signal }) : Promise.resolve(null)]);
      if (signal?.aborted) return;
      setItems(list.data.requests); setPages(list.data.pages); setBalances(funds?.data.balances || []); setError("");
    } catch (e) { if (!signal?.aborted) setError(getApiErrorMessage(e, "Could not load money requests.")); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [propertyId, manager, page, status]);
  useEffect(() => {
    const controller = new AbortController(); void refresh(controller.signal);
    const timer = setInterval(() => { if (!document.hidden) void refresh(controller.signal); }, 30000);
    const focus = () => { if (!document.hidden) void refresh(controller.signal); };
    window.addEventListener("focus", focus);
    return () => { controller.abort(); clearInterval(timer); window.removeEventListener("focus", focus); };
  }, [refresh]);
  const requestedId = useSearchParams().get("request");
  useEffect(() => { if (!requestedId) return; const controller = new AbortController(); api.get(`/money-requests/${requestedId}`, { params: { property_id: propertyId }, signal: controller.signal }).then(r => setSelected(r.data.request)).catch(e => { if (!controller.signal.aborted) setError(getApiErrorMessage(e)); }); return () => controller.abort(); }, [propertyId, requestedId]);
  const open = async (item: Request) => { try { setSelected((await api.get(`/money-requests/${item._id}`, { params: { property_id: propertyId } })).data.request); } catch (e) { setError(getApiErrorMessage(e)); } };
  const changed = (record: Request) => { setSelected(record); void refresh(); };
  return <main className="pms-page min-w-0 pms-card-stack text-ink">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-3xl font-bold">Money requests</h1><p className="mt-2 text-sm text-slate-500">Request work funds. The Owner approves, then records the actual payment.</p>{manager && <Link className="mt-2 inline-block text-sm text-blue-600" href={`/properties/${propertyId}/financials-2`}>View Financials</Link>}</div><div className="flex gap-2"><button className="rounded-xl border border-line px-4 py-2" disabled={loading} onClick={() => void refresh()}>Refresh</button><button className={primaryClass} onClick={() => setCreate(true)}>Request money</button></div></header>
    {error && <p role="alert" className="rounded-xl border border-red-200 p-4 text-red-600">{error}</p>}
    {manager && <section className="rounded-2xl border border-line bg-white shadow-sm p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Recorded funds balance</h2>{owner && <button className="rounded-lg border border-line px-3 py-2 text-sm font-semibold text-blue-600" onClick={() => setOpening(true)}>Set opening balance</button>}</div><p className="mt-2 text-sm text-slate-500">Opening funds plus payments received and returned advances, less completed payments out. Pending requests and unpaid invoices do not change this balance. This includes recorded cash/bank movements, not a live bank balance.</p><div className="mt-4 flex flex-wrap gap-4">{balances.length ? balances.map(b => <div key={b.currency} className="rounded-xl border border-line p-4"><p className={`text-2xl font-bold ${b.balance < 0 ? "text-red-600" : "text-emerald-600"}`}>{money(b.balance, b.currency)}</p><p className="mt-2 text-xs text-slate-500">Opening: {money(b.opening_balance || 0, b.currency)}</p>{b.opening_set_at && <p className="mt-1 text-xs text-slate-500">Set by {b.opening_set_by} · {date(b.opening_set_at)}</p>}<p className="mt-2 text-xs text-slate-500">Received / returned: {money(b.received, b.currency)} · Paid out: {money(b.paid_out, b.currency)}</p></div>) : <p className="text-sm text-slate-500">No recorded cash movements yet.</p>}</div></section>}
    <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4"><h2 className="font-semibold">{manager ? "Property money requests" : "My money requests"}</h2><select aria-label="Request status" className={`${fieldClass} !w-auto`} value={status} onChange={e => { setPage(1); setStatus(e.target.value); }}>{["all", "pending", "approved", "paid", "rejected", "cancelled"].map(s => <option key={s} value={s}>{s === "all" ? "All statuses" : pretty(s)}</option>)}</select></div><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-slate-50 text-slate-500"><tr>{["Request", "Requested by", "Purpose", "Amount", "Status", "Action"].map(s => <th key={s} className="p-4">{s}</th>)}</tr></thead><tbody>{items.map(item => <tr key={item._id} className="border-t border-line"><td className="p-4"><b>{item.request_no}</b><p className="mt-1 text-xs text-slate-500">{date(item.created_at)}</p></td><td className="p-4">{item.requester.name}<p className="text-xs text-slate-500">{pretty(item.requester_role)}</p></td><td className="max-w-xs break-words p-4">{item.purpose}<p className="text-xs text-slate-500">{item.kind === "advance" ? item.settled_at ? "Advance settled" : item.spending_report ? "Spending reported" : "Advance" : "Work expense"}</p></td><td className="whitespace-nowrap p-4 font-semibold">{money(item.amount, item.currency)}</td><td className="p-4"><Badge status={item.status} /></td><td className="p-4"><button className="rounded-lg border border-line px-3 py-2 text-blue-600" onClick={() => void open(item)}>View</button></td></tr>)}</tbody></table></div>{!items.length && <p className="p-10 text-center text-slate-500">{loading ? "Loading requests…" : "No matching money requests."}</p>}<footer className="flex items-center justify-end gap-3 border-t border-line p-4 text-sm"><button disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button><span>{page} / {pages}</span><button disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Next</button></footer></section>
    {opening && owner && <OpeningBalanceForm propertyId={propertyId} balances={balances} onClose={() => setOpening(false)} onSaved={() => { setOpening(false); setToast("Opening balance saved once."); void refresh(); }} />}
    {create && <NewRequest propertyId={propertyId} onClose={() => setCreate(false)} onSaved={() => { setCreate(false); setToast("Money request submitted. No funds deducted."); void refresh(); }} />}
    {selected && <RequestDetails key={selected._id + ":" + (selected.spending_report?.submitted_at || "")} propertyId={propertyId} item={selected} owner={owner} fundsBalance={balances.find(b => b.currency === selected.currency)?.balance} onClose={() => setSelected(null)} onChanged={changed} />}
  </main>;
}
function NewRequest({ propertyId, onClose, onSaved }: { propertyId: string; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState(""), [currency, setCurrency] = useState("LKR"), [purpose, setPurpose] = useState(""), [kind, setKind] = useState("advance"), [busy, setBusy] = useState(false), [error, setError] = useState("");
  return <Sheet title="Request money" subtitle="The request is sent to the property Owner. It does not deduct funds." onClose={() => { if (!busy) onClose(); }}><form className="space-y-4" onSubmit={async e => { e.preventDefault(); if (busy) return; setBusy(true); try { await api.post("/money-requests", { property_id: propertyId, amount: Number(amount), currency, purpose: purpose.trim(), kind }); onSaved(); } catch (e) { setError(getApiErrorMessage(e)); } finally { setBusy(false); } }}><Field label="Amount"><input required type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} className={fieldClass} /></Field><Field label="Currency"><input required pattern="[A-Z]{3}" maxLength={3} value={currency} onChange={e => setCurrency(e.target.value.toUpperCase())} className={fieldClass} /></Field><Field label="What is the money for?"><textarea required minLength={5} maxLength={1000} value={purpose} onChange={e => setPurpose(e.target.value)} className={fieldClass} /></Field><Field label="Request type"><select value={kind} onChange={e => setKind(e.target.value)} className={fieldClass}><option value="advance">Advance — money needed before spending</option><option value="expense">Work expense — cost already known</option></select></Field><p className="text-sm text-slate-500">The payment recipient is you, the signed-in requester. Receipts can be added after submitting. An advance is counted as a cost only when the Owner settles the actual spending.</p>{error && <p role="alert" className="text-red-600">{error}</p>}<button disabled={busy || purpose.trim().length < 5} className={primaryClass}>{busy ? "Submitting…" : "Submit request"}</button></form></Sheet>;
}
function RequestDetails({ propertyId, item, owner, fundsBalance, onClose, onChanged }: { propertyId: string; item: Request; owner: boolean; fundsBalance?: number; onClose: () => void; onChanged: (r: Request) => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [note, setNote] = useState("");
  const [paidAt, setPaidAt] = useState(now()), [method, setMethod] = useState("bank_transfer"), [other, setOther] = useState(""), [reference, setReference] = useState(""), [confirmed, setConfirmed] = useState(false);
  const [spent, setSpent] = useState(item.spending_report ? String(item.spending_report.amount_spent) : ""), [returned, setReturned] = useState(false);
  const report = item.spending_report;
  const isRequester = item.requester_id === loadCurrentSessionUser().id;
  const openAdvance = item.status === "paid" && item.kind === "advance" && !item.settled_at;
  const reportReceipt = item.receipts.find(receipt => receipt._id === report?.receipt_id);

  async function submitSpending(input: { amount_spent: number; note: string }, file: File | null, receiptId: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      let receipt;
      if (file) {
        if (file.size > 3 * 1024 * 1024) throw new Error("Choose a receipt no larger than 3 MB.");
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(new Error("Could not read the receipt file."));
          reader.readAsDataURL(file);
        });
        receipt = { name: file.name, content_type: file.type, data };
      }
      const response = await api.post("/money-requests/" + item._id + "/report-spending", {
        property_id: propertyId, version: item.version, ...input,
        ...(receipt ? { receipt } : receiptId ? { receipt_id: receiptId } : {})
      });
      onChanged(response.data.request);
    } catch (error) {
      setError(getApiErrorMessage(error, error instanceof Error ? error.message : "Could not send the spending report."));
    } finally {
      setBusy(false);
    }
  }

  const run = async (action: string, body: object = {}) => { if (busy) return; setBusy(true); setError(""); try { const response = await api.post(`/money-requests/${item._id}/${action}`, { property_id: propertyId, version: item.version, note: note.trim(), ...body }); onChanged(response.data.request); } catch (e) { setError(getApiErrorMessage(e)); } finally { setBusy(false); } };
  const upload = async (file?: File) => {
    if (!file || busy) return;
    if (file.size > 3 * 1024 * 1024) { setError("Choose a receipt no larger than 3 MB."); return; }
    setBusy(true); setError("");
    try { const data = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(",")[1]); reader.onerror = reject; reader.readAsDataURL(file); }); const response = await api.post(`/money-requests/${item._id}/receipts`, { property_id: propertyId, name: file.name, content_type: file.type, data }); onChanged(response.data.request); } catch (e) { setError(getApiErrorMessage(e)); } finally { setBusy(false); }
  };
  const download = async (receipt: Receipt) => { try { const response = await api.get(`/money-requests/${item._id}/receipts/${receipt._id}`, { params: { property_id: propertyId }, responseType: "blob" }); const url = URL.createObjectURL(response.data); const a = document.createElement("a"); a.href = url; a.download = receipt.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (e) { setError(getApiErrorMessage(e)); } };
  return <Sheet title={item.request_no} subtitle={`Requested by ${item.requester.name} · ${pretty(item.requester_role)}`} onClose={() => { if (!busy) onClose(); }}><div className="pms-card-stack"><Badge status={item.status} /><p className="text-3xl font-bold">{money(item.amount, item.currency)}</p><p className="whitespace-pre-wrap">{item.purpose}</p><p className="text-sm text-slate-500">{item.kind === "advance" ? "Advance" : "Work expense"} · Only Paid deducts recorded funds.</p>{error && <p role="alert" className="text-red-600">{error}</p>}
    {owner && ["pending", "approved"].includes(item.status) && <div className="space-y-3 rounded-xl border border-line p-4"><Field label="Owner note"><textarea maxLength={1000} value={note} onChange={e => setNote(e.target.value)} className={fieldClass} /></Field><div className="flex flex-wrap gap-3">{item.status === "pending" && <button disabled={busy} className={primaryClass} onClick={() => void run("approve")}>Approve request</button>}<button disabled={busy || note.trim().length < 5} className="rounded-xl border border-red-300 px-4 py-2 text-red-600" onClick={() => void run("reject")}>Reject request</button></div><p className="text-xs text-slate-500">Approval does not deduct funds. Record payment after the actual bank/cash handover.</p></div>}
    {owner && item.status === "approved" && <form className="space-y-4 rounded-xl border border-line p-4" onSubmit={e => { e.preventDefault(); void run("pay", { paid_at: paidAt, payment_method: method, payment_method_details: other.trim(), payment_reference: reference.trim(), payment_confirmed: confirmed }); }}><h3 className="font-semibold">Record actual payment</h3>{fundsBalance !== undefined && <p className={`rounded-lg border border-line p-3 text-sm font-semibold ${fundsBalance < item.amount ? "text-orange-600" : "text-emerald-600"}`}>Recorded funds: {money(fundsBalance, item.currency)}{fundsBalance < item.amount && " — below this request amount. Check your records and actual bank/cash funds before paying."}</p>}<p className="text-sm text-slate-500">Pay {item.requester.name} outside the PMS, then record it here. This does not send a bank transfer.</p><Field label="Actual payment date and time"><input required type="datetime-local" max={now()} value={paidAt} onChange={e => setPaidAt(e.target.value)} className={fieldClass} /></Field><Field label="Payment method"><select value={method} onChange={e => { setMethod(e.target.value); setOther(""); }} className={fieldClass}>{["cash", "bank_transfer", "cheque", "other"].map(s => <option key={s} value={s}>{pretty(s)}</option>)}</select></Field>{method === "other" && <Field label="Please specify payment method"><input required maxLength={150} value={other} onChange={e => setOther(e.target.value)} className={fieldClass} /></Field>}<Field label="Payment reference (optional)"><input maxLength={150} value={reference} onChange={e => setReference(e.target.value)} className={fieldClass} /></Field><label className="flex gap-2 text-sm"><input required type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />I confirm this money has actually been paid to the requester.</label><button disabled={busy || !confirmed || (method === "other" && !other.trim())} className={primaryClass}>Mark Paid</button></form>}
    {item.status === "paid" && <section className="rounded-xl border border-line p-4 text-sm"><p>Paid by {item.paid_by?.name} · {item.paid_at && date(item.paid_at)}</p><p className="mt-2">{pretty(item.payment_method || "")} {item.payment_method_details && `— ${item.payment_method_details}`}</p>{item.payment_reference && <p className="mt-2 break-words">Reference: {item.payment_reference}</p>}<p className="mt-2 font-semibold">Already deducted from recorded funds. Do not create another paid expense for this payment.</p>{item.settled_at && <p className="mt-2">Settled: spent {money(item.actual_spent || 0, item.currency)} · Returned {money(item.returned_amount || 0, item.currency)}</p>}</section>}
    {report && (
      <section className="space-y-2 rounded-xl border border-line p-4 text-sm">
        <h3 className="font-semibold">Spending report{!item.settled_at && <span className="ml-2 font-normal text-slate-500">Awaiting Owner settlement</span>}</h3>
        <p>Reported by {report.submitted_by.name} · {date(report.submitted_at)}</p>
        <p><strong>Spent:</strong> {money(report.amount_spent, item.currency)} <span className="ml-2"><strong>Unused:</strong> {money(report.unused_amount, item.currency)}</span></p>
        {report.note && <p className="whitespace-pre-wrap break-words">{report.note}</p>}
        {reportReceipt && <button type="button" className="text-left text-blue-600" onClick={() => void download(reportReceipt)}>Download receipt: {reportReceipt.name}</button>}
      </section>
    )}
    {openAdvance && isRequester && <SpendingReportForm key={report?.submitted_at || "new"} item={item} busy={busy} onSubmit={submitSpending} />}
    {owner && openAdvance && <form className="space-y-3 rounded-xl border border-line p-4" onSubmit={e => { e.preventDefault(); void run("settle", { actual_spent: Number(spent), return_confirmed: returned }); }}><h3 className="font-semibold">Settle advance</h3><p className="text-sm text-slate-500">Review receipts. Actual spending becomes an expense without deducting the money again.</p><Field label="Actual amount spent"><input required type="number" min="0" max={item.amount} step="0.01" value={spent} onChange={e => { setSpent(e.target.value); setReturned(false); }} className={fieldClass} /></Field><Field label="Settlement note"><textarea required minLength={5} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} className={fieldClass} /></Field>{spent !== "" && Number(spent) < item.amount && <label className="flex gap-2 text-sm"><input required type="checkbox" checked={returned} onChange={e => setReturned(e.target.checked)} />I confirm {money(item.amount - Number(spent), item.currency)} of unused money has actually been returned.</label>}<button disabled={busy || spent === "" || note.trim().length < 5 || (Number(spent) < item.amount && !returned)} className={primaryClass}>Settle advance</button></form>}
    <section className="space-y-3"><h3 className="font-semibold">Receipts / payment proof</h3><p className="text-xs text-slate-500">Optional JPG, PNG or PDF, up to 3 MB each. Maximum 3. Uploading a receipt does not deduct money.</p>{item.receipts.map(r => <button key={r._id} className="block text-left text-sm text-blue-600" onClick={() => void download(r)}>{r.name} · Download</button>)}{(owner || (isRequester && !openAdvance)) && !["rejected", "cancelled"].includes(item.status) && item.receipts.length < 3 && <input aria-label="Upload receipt" type="file" accept="image/jpeg,image/png,application/pdf" disabled={busy} onChange={e => { void upload(e.target.files?.[0]); e.target.value = ""; }} />}</section>
    {item.status === "pending" && item.requester_id === loadCurrentSessionUser().id && <button disabled={busy} className="text-sm text-red-600" onClick={() => { const reason = window.prompt("Why are you cancelling this request?"); if (reason?.trim().length && reason.trim().length >= 5) void run("cancel", { note: reason.trim() }); }}>Cancel my request</button>}
    <section className="pms-card-stack"><h3 className="font-semibold">Request history</h3>{item.history.map((h, i) => <div key={i} className="rounded-lg border border-line p-3 text-sm"><b>{h.action === "spending_reported" ? "Spending reported" : pretty(h.action)}</b> · {h.actor.name}<p className="text-xs text-slate-500">{date(h.at)}</p>{h.note && <p className="mt-1 whitespace-pre-wrap">{h.note}</p>}</div>)}</section>
  </div></Sheet>;
}

function SpendingReportForm({ item, busy, onSubmit }: {
  item: Request;
  busy: boolean;
  onSubmit: (report: { amount_spent: number; note: string }, file: File | null, receiptId: string) => Promise<void>;
}) {
  const previous = item.spending_report;
  const [amount, setAmount] = useState(previous ? String(previous.amount_spent) : "");
  const [note, setNote] = useState(previous?.note || "");
  const [receiptId, setReceiptId] = useState(previous?.receipt_id || "");
  const [file, setFile] = useState<File | null>(null);
  const [editing, setEditing] = useState(!previous);
  const spent = Number(amount);
  const valid = amount.trim() !== "" && Number.isFinite(spent) && spent >= 0 && spent <= item.amount;
  const unused = Math.round((item.amount - spent) * 100) / 100;

  if (!editing) {
    return <button type="button" className="text-sm font-semibold text-blue-600" disabled={busy} onClick={() => setEditing(true)}>Edit spending report</button>;
  }

  return (
    <form className="space-y-4 rounded-xl border border-line p-4" onSubmit={async event => {
      event.preventDefault();
      if (valid && !busy) await onSubmit({ amount_spent: spent, note: note.trim() }, file, receiptId);
    }}>
      <h3 className="font-semibold">Report advance spending</h3>
      <Field label="Amount spent">
        <input required type="number" min="0" max={item.amount} step="0.01" value={amount} onChange={event => setAmount(event.target.value)} disabled={busy} className={fieldClass} />
      </Field>
      <p className="text-sm" aria-live="polite">Unused amount to return: <strong>{valid ? money(unused, item.currency) : "Enter the amount spent"}</strong></p>
      <Field label="Spending note (optional)">
        <textarea maxLength={1000} value={note} onChange={event => setNote(event.target.value)} disabled={busy} className={fieldClass} />
      </Field>
      {item.receipts.length > 0 && (
        <Field label="Use an attached receipt (optional)">
          <select value={receiptId} onChange={event => setReceiptId(event.target.value)} disabled={busy || !!file} className={fieldClass}>
            <option value="">Select a receipt</option>
            {item.receipts.map(receipt => <option key={receipt._id} value={receipt._id}>{receipt.name}</option>)}
          </select>
        </Field>
      )}
      {item.receipts.length < 3 && !receiptId && (
        <Field label="Attach a receipt (optional)">
          <input type="file" accept="image/jpeg,image/png,application/pdf" disabled={busy} onChange={event => setFile(event.target.files?.[0] || null)} />
          <span className="text-xs text-slate-500">JPG, PNG or PDF up to 3 MB.</span>
        </Field>
      )}
      <p className="text-sm text-slate-500">Send the amounts and receipt to the Owner for review. Return any unused money to the Owner so they can settle the advance.</p>
      <button disabled={busy || !valid} className={primaryClass}>{busy ? "Submitting…" : previous ? "Send updated report to Owner" : "Submit to Owner"}</button>
    </form>
  );
}
