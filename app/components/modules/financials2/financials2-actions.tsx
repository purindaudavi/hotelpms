"use client";
import { useEffect, useRef, useState, type ReactNode, type FormEvent } from "react";
import { X, Search } from "lucide-react";
import { api, getApiErrorMessage } from "@/app/lib/api";
import { getReservations } from "@/app/lib/bookings-api";
import { createInvoice, createStayExtensionDraft, type Invoice, type PendingStayExtension } from "@/app/lib/financial-documents-api";
import type { BackendPurchase, BackendExpense } from "@/app/lib/purchases-expenses-api";
import { dateLabel, localToday, money, pretty, supplierPaymentMethod } from "./financials2-data";
import { formatShortDate } from "../reservation/utils";

export const fieldClass = "min-w-0 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60";
export const primaryClass = "rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";
export function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="grid min-w-0 gap-2 text-sm font-medium">{label}{children}</label>; }
export function Status({ value }: { value: string }) { return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${value === "draft" ? "bg-rose-100 text-rose-700" : value === "unpaid" ? "bg-orange-100 text-orange-800 dark:bg-orange-950/50 dark:text-orange-300" : ["pending", "to_be_paid", "partially_paid"].includes(value) ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300" : value === "voided" ? "bg-slate-100 text-slate-500 dark:bg-slate-800" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"}`}>{pretty(value)}</span>; }
export function Sheet({ title, subtitle, children, onClose }: { title: string; subtitle?: string; children: ReactNode; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const dismiss = useRef(onClose); dismiss.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.stopPropagation(); dismiss.current(); }
      if (event.key === "Tab") {
        const items = [...(panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]') || [])].filter(item => item.getClientRects().length > 0);
        const first = items[0], last = items[items.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown", handler);
    return () => { document.removeEventListener("keydown", handler); if (before?.isConnected) before.focus(); };
  }, []);
  return <div className="fixed inset-0 z-[65] bg-slate-950/40" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><div role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel} className="absolute inset-y-0 right-0 flex w-full max-w-2xl flex-col bg-white text-ink shadow-2xl outline-none"><header className="flex shrink-0 items-start justify-between gap-3 border-b border-line p-5"><div><h2 className="text-xl font-bold">{title}</h2>{subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}</div><button type="button" aria-label={`Close ${title}`} onClick={onClose} className="rounded-lg border border-line p-2"><X size={18} /></button></header><div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div></div></div>;
}

export type InvoiceAction = "payment" | "credit" | "refund";
export function InvoicePicker({ invoices, action, onChoose, onClose }: { invoices: Invoice[]; action: InvoiceAction; onChoose: (id: string) => void; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const eligible = invoices.filter(invoice => !["draft", "voided"].includes(invoice.status) && (action === "payment" ? invoice.balance_due > 0 : action === "refund" ? invoice.refund_due > 0 : invoice.status !== "credited"));
  const filtered = eligible.filter(item => `${item.invoice_no} ${item.reservation_no} ${item.billing_snapshot.name} ${item.billing_snapshot.email}`.toLowerCase().includes(search.toLowerCase()));
  const title = action === "payment" ? "Receive guest payment" : action === "credit" ? "Create credit note" : "Record guest refund";
  return <Sheet title={title} subtitle="Choose the invoice to open its bill and available actions." onClose={onClose}><label className="relative block"><span className="sr-only">Find an invoice</span><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input autoFocus value={search} onChange={event => setSearch(event.target.value)} className={`${fieldClass} pl-9`} placeholder="Guest, invoice or reservation" /></label><p className="my-4 text-sm text-slate-500">{action === "payment" ? "Use Record Payment on the selected invoice. Enter only the money actually received." : action === "credit" ? "Use Create Credit Note on the selected invoice. Credits reduce the bill; they do not move cash." : "Use Create Refund on the selected invoice. A refund due and an original payment are required."}</p><div className="space-y-2">{filtered.map(item => <button key={item._id} onClick={() => onChoose(item._id)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-line p-4 text-left hover:bg-slate-50"><div><p className="font-semibold">{item.billing_snapshot.name}</p><p className="text-xs text-slate-500">{item.invoice_no} · {item.reservation_no}</p></div><div className="text-right"><p className="font-semibold">{money(action === "refund" ? item.refund_due : action === "payment" ? item.balance_due : item.grand_total - item.credited_amount, item.currency)}</p><p className="text-xs text-slate-500">{action === "refund" ? "Refund due" : action === "payment" ? "To collect" : "Available to credit"}</p></div></button>)}{!filtered.length && <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-slate-500">No eligible invoices found.</p>}</div></Sheet>;
}

export function NewInvoice({ propertyId, invoices, extensions, extensionError, canOverride, onClose, onCreated, onViewInvoices }: {
  propertyId: string;
  invoices: Invoice[];
  extensions: PendingStayExtension[];
  extensionError: string;
  canOverride: boolean;
  onClose: () => void;
  onCreated: (invoice: Invoice) => void;
  onViewInvoices: () => void;
}) {
  const [source, setSource] = useState<"extensions" | "reservations">(extensions.length ? "extensions" : "reservations");
  const [reservations, setReservations] = useState<Awaited<ReturnType<typeof getReservations>>>([]);
  const [reservationId, setReservationId] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reservationsError, setReservationsError] = useState("");
  const [loading, setLoading] = useState(true);
  const [override, setOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [overrideConfirmed, setOverrideConfirmed] = useState(false);
  const showExtensions = source === "extensions";
  const showOverride = canOverride && !showExtensions && override;
  const selectedExtension = extensions.find(item => item.reservation_id === reservationId);
  const stayInvoices = invoices.filter(invoice => !["voided", "credited"].includes(invoice.status) && invoice.line_items.some(line =>
    line.source_type === "accommodation" || (line.source_type === "meal" && line.source_id?.startsWith("meal-allocation:"))
  ));
  const invoicedStays = new Set(stayInvoices.map(invoice => invoice.reservation_id));
  const originalInvoices = new Map(stayInvoices.filter(invoice => !invoice.stay_override && !invoice.extension_of &&
    ["issued", "paid", "partially_paid"].includes(invoice.status)).map(invoice => [invoice.reservation_id, invoice]));
  const overrideDrafts = new Set(stayInvoices.filter(invoice => invoice.stay_override && invoice.status === "draft").map(invoice => invoice.reservation_id));
  const eligibleReservations = showOverride
    ? reservations.filter(item => item.total > 0 && originalInvoices.has(item.id) && !overrideDrafts.has(item.id))
    : reservations.filter(item => !invoicedStays.has(item.id) && !extensions.some(extension => extension.reservation_id === item.id));
  const selectedReservation = eligibleReservations.find(item => item.id === reservationId);
  const originalInvoice = showOverride ? originalInvoices.get(reservationId) : undefined;
  const canCreate = showExtensions ? Boolean(selectedExtension)
    : Boolean(selectedReservation && (!showOverride || (originalInvoice && overrideConfirmed && overrideReason.trim())));
  const sourceError = showExtensions ? extensionError : reservationsError;

  useEffect(() => {
    const controller = new AbortController();
    void getReservations(propertyId, controller.signal).then(values => {
      if (!controller.signal.aborted) setReservations(values.filter(item => !["Cancelled", "No Show", "Blocked"].includes(item.status) && (!item.websitePayment || item.websitePayment.status === "paid")));
    }).catch(failure => {
      if (!controller.signal.aborted) setReservationsError(getApiErrorMessage(failure, "Could not load reservations."));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [propertyId]);

  function resetSelection() {
    setReservationId("");
    setDue("");
    setError("");
    setOverrideReason("");
    setOverrideConfirmed(false);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !canCreate) return;
    setBusy(true);
    setError("");
    try {
      const invoice = showExtensions && selectedExtension
        ? await createStayExtensionDraft(propertyId, selectedExtension)
        : await createInvoice(propertyId, reservationId, {
            dueDate: due || undefined,
            stayOverride: originalInvoice ? { invoiceId: originalInvoice._id, reason: overrideReason.trim() } : undefined
          });
      onCreated(invoice);
    } catch (failure) {
      setError(getApiErrorMessage(failure, "Could not create invoice."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Create guest invoice" onClose={() => { if (!busy) onClose(); }}>
      <form className="space-y-5" onSubmit={submit}>
        <div role="group" aria-label="Reservations to invoice" className="flex flex-wrap gap-1 rounded-xl border border-line bg-slate-50 p-1">
          {([["extensions", "Pending stay extensions"], ["reservations", "Other reservations"]] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={source === value}
              disabled={busy}
              onClick={() => { if (source !== value) { setSource(value); setOverride(false); resetSelection(); } }}
              className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${source === value ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {showExtensions ? (
          extensions.length > 0 ? (
            <Field label="Stay extension">
              <select required disabled={busy} value={reservationId} onChange={event => { setReservationId(event.target.value); setError(""); }} className={fieldClass}>
                <option value="">Choose a pending stay extension</option>
                {extensions.map(item => (
                  <option key={item.reservation_id} value={item.reservation_id}>
                    {item.reservation_no} · {formatShortDate(item.from_date)} · {item.nights === 1 ? "Extra night" : `${item.nights} extra nights`} · {money(item.amount, item.currency)}
                  </option>
                ))}
              </select>
            </Field>
          ) : !extensionError && <p className="text-sm text-slate-500">No stay extensions are waiting for a draft invoice.</p>
        ) : (
          <>
            {canOverride && (
              <button type="button" aria-expanded={showOverride} disabled={busy} onClick={() => { setOverride(!showOverride); resetSelection(); }} className="text-sm font-semibold text-blue-600">
                {showOverride ? "Back to standard invoice" : "Override: bill the full stay again"}
              </button>
            )}
            {showOverride && (
              <div className=" invoice-override-warning rounded-xl border p-4 text-sm">
                <p className="font-semibold">This can bill the same nights twice</p>
                <p className="mt-1">A separate draft uses the full saved stay. Issuing it adds another charge to the guest balance. The original invoice remains active.</p>
              </div>
            )}
            <Field label="Reservation">
              <select required disabled={busy || loading || !eligibleReservations.length} value={reservationId} onChange={event => { setReservationId(event.target.value); setOverrideConfirmed(false); setError(""); }} className={fieldClass}>
                <option value="">{loading ? "Loading reservations…" : "Choose a reservation"}</option>
                {eligibleReservations.map(item => <option key={item.id} value={item.id}>{item.resNo} · {item.guest}{showOverride && ` (${originalInvoices.get(item.id)?.invoice_no})`}</option>)}
              </select>
            </Field>
            {!loading && !reservationsError && !eligibleReservations.length && <p className="text-sm text-slate-500">{showOverride ? "No reservations with an issued stay invoice are available for this override. Open existing invoices to check for drafts." : "No other reservations are eligible for a new invoice."}</p>}
            {selectedReservation && <Field label="Due date (optional)"><input type="date" value={due} onChange={event => setDue(event.target.value)} className={fieldClass} disabled={busy} /></Field>}
            {selectedReservation && originalInvoice && (
              <div className="space-y-3">
                <p className="text-sm">Existing invoice <strong>{originalInvoice.invoice_no}</strong> ({money(originalInvoice.grand_total, originalInvoice.currency)})</p>
                <p className="text-sm">Saved stay total <strong>{money(selectedReservation.total, selectedReservation.currency || originalInvoice.currency)}</strong>. Review the exact charges on the draft before issuing it.</p>
                <Field label="Reason for billing the stay again"><textarea required maxLength={500} rows={2} value={overrideReason} onChange={event => setOverrideReason(event.target.value)} className={fieldClass} disabled={busy} /></Field>
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={overrideConfirmed} onChange={event => setOverrideConfirmed(event.target.checked)} disabled={busy} className="mt-1" />I want to create a separate full-stay draft for this booking.</label>
              </div>
            )}
          </>
        )}

        {showExtensions && selectedExtension && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
            <p className="font-semibold">{selectedExtension.guest_name} · {money(selectedExtension.amount, selectedExtension.currency)}</p>
            <p className="mt-1">Added stay from {formatShortDate(selectedExtension.from_date)} to checkout on {formatShortDate(selectedExtension.to_date)}.</p>
          </div>
        )}
        {(error || sourceError) && <p role="alert" className="text-sm text-red-600">{error || sourceError}</p>}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <button type="submit" disabled={!canCreate || busy} className={primaryClass}>{busy ? "Creating…" : showOverride ? "Create additional draft" : "Create draft invoice"}</button>
          {!showExtensions && <button type="button" disabled={busy} onClick={onViewInvoices} className="text-sm font-semibold text-blue-600">View existing invoices</button>}
        </div>
      </form>
    </Sheet>
  );
}

export function CostForm({ propertyId, kind, onClose, onSaved }: { propertyId: string; kind: "expense" | "purchase"; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState(""); const [currency, setCurrency] = useState("LKR"); const [date, setDate] = useState(localToday()); const [due, setDue] = useState(localToday()); const [category, setCategory] = useState(""); const [supplier, setSupplier] = useState(""); const [reference, setReference] = useState(""); const [method, setMethod] = useState("cash"); const [description, setDescription] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const supplierBill = kind === "purchase";
  async function submit(event: FormEvent) { event.preventDefault(); if (busy) return; setBusy(true); setError(""); try { await api.post(supplierBill ? "/purchases" : "/expenses", supplierBill ? { property_id: propertyId, purchase_date: date, due_date: due, supplier_name: supplier.trim(), supplier_invoice_no: reference.trim(), amount: Number(amount), currency, narration: description.trim() } : { property_id: propertyId, expense_date: date, expense_type: category.trim(), paid_using: method, description: description.trim(), amount: Number(amount), currency }); onSaved(); } catch (failure) { setError(getApiErrorMessage(failure, "Could not save financial record.")); } finally { setBusy(false); } }
  return <Sheet title={supplierBill ? "Record a bill" : "Record paid expense"} subtitle={supplierBill ? "Creates an unpaid purchase. Payment is recorded separately after the supplier is paid." : "Use this after paying a hotel running cost. It records money out immediately."} onClose={() => { if (!busy) onClose(); }}><form onSubmit={submit} className="space-y-5"><div className="grid gap-4 sm:grid-cols-2"><Field label={supplierBill ? "Purchase date" : "Expense date"}><input type="date" required value={date} onChange={event => setDate(event.target.value)} disabled={busy} className={fieldClass} /></Field>{supplierBill ? <Field label="Payment due date"><input type="date" required min={date} value={due} onChange={event => setDue(event.target.value)} disabled={busy} className={fieldClass} /></Field> : <Field label="Expense type"><input required maxLength={150} placeholder="Electricity, cleaning, repairs…" value={category} onChange={event => setCategory(event.target.value)} disabled={busy} className={fieldClass} /></Field>}{supplierBill && <><Field label="Supplier name"><input required maxLength={200} value={supplier} onChange={event => setSupplier(event.target.value)} disabled={busy} className={fieldClass} /></Field><Field label="Supplier invoice number"><input required maxLength={100} value={reference} onChange={event => setReference(event.target.value)} disabled={busy} className={fieldClass} /></Field></>}<Field label="Amount"><input type="number" required min="0.01" step="0.01" value={amount} onChange={event => setAmount(event.target.value)} disabled={busy} className={fieldClass} /></Field><Field label="Currency"><input required pattern="[A-Z]{3}" maxLength={3} value={currency} onChange={event => setCurrency(event.target.value.toUpperCase())} disabled={busy} className={fieldClass} /></Field>{!supplierBill && <Field label="Paid using"><select value={method} onChange={event => setMethod(event.target.value)} disabled={busy} className={fieldClass}>{["cash", "bank_transfer", "credit_card", "debit_card", "other"].map(value => <option key={value} value={value}>{pretty(value)}</option>)}</select></Field>}</div><Field label="Description"><textarea maxLength={1000} value={description} onChange={event => setDescription(event.target.value)} disabled={busy} className={fieldClass} rows={3} /></Field><p className="text-xs text-slate-500">Record each cost once. If it already exists as a bill, record its payment instead of adding an expense.</p>{error && <p role="alert" className="text-sm text-red-600">{error}</p>}<button disabled={busy} className={primaryClass}>{busy ? "Saving…" : supplierBill ? "Save unpaid bill" : "Record paid expense"}</button></form></Sheet>;
}

export function SupplierBill({ propertyId, purchase, canVoid, onClose, onSaved }: { propertyId: string; purchase: BackendPurchase; canVoid: boolean; onClose: () => void; onSaved: () => void }) {
  const [method, setMethod] = useState("bank_transfer"); const [otherMethod, setOtherMethod] = useState(""); const [reference, setReference] = useState(""); const [date, setDate] = useState(localToday()); const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [confirmed, setConfirmed] = useState(false);
  async function run(action: () => Promise<unknown>) { if (busy) return; setBusy(true); setError(""); try { await action(); onSaved(); } catch (failure) { setError(getApiErrorMessage(failure, "Could not update bill.")); } finally { setBusy(false); } }
  return <Sheet title={purchase.purchase_no} subtitle={purchase.supplier_name} onClose={() => { if (!busy) onClose(); }}><div className="space-y-5"><Status value={purchase.status} /><div className="rounded-xl bg-slate-50 p-5"><p className="text-xs text-slate-500">Bill</p><p className="mt-2 text-3xl font-bold">{money(purchase.amount, purchase.currency)}</p><p className="mt-3 text-sm">Invoice {purchase.supplier_invoice_no} · Due {dateLabel(purchase.due_date)}</p><p className="mt-2 whitespace-pre-wrap text-sm text-slate-500">{purchase.narration}</p></div>{purchase.status === "to_be_paid" && <form className="space-y-4" onSubmit={event => { event.preventDefault(); if (!confirmed || (method === "other" && !otherMethod.trim())) return; void run(() => api.post(`/purchases/${purchase._id}/pay`, { property_id: propertyId, paid_at: date, payment_method: method, ...(method === "other" ? { payment_method_details: otherMethod.trim() } : {}), payment_reference: reference.trim() })); }}><h3 className="font-semibold">Record full supplier payment</h3><Field label="Payment date"><input type="date" required max={localToday()} value={date} onChange={event => setDate(event.target.value)} disabled={busy} className={fieldClass} /></Field><Field label="Payment method"><select value={method} onChange={event => { setMethod(event.target.value); if (event.target.value !== "other") setOtherMethod(""); }} disabled={busy} className={fieldClass}>{["cash", "bank_transfer", "cheque", "other"].map(value => <option key={value} value={value}>{pretty(value)}</option>)}</select></Field>{method === "other" && <Field label="Please specify payment method"><input required maxLength={150} placeholder="For example, Mobile wallet" value={otherMethod} onChange={event => setOtherMethod(event.target.value)} disabled={busy} className={fieldClass} /></Field>}<Field label="Payment reference"><input maxLength={150} value={reference} onChange={event => setReference(event.target.value)} disabled={busy} className={fieldClass} /></Field><label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={confirmed} onChange={event => setConfirmed(event.target.checked)} disabled={busy} className="mt-1" />The supplier has received the full {money(purchase.amount, purchase.currency)}. This records that payment.</label><button disabled={busy || !confirmed || (method === "other" && !otherMethod.trim())} className={primaryClass}>Record supplier payment</button></form>}{purchase.status === "paid" && <section aria-label="Recorded supplier payment" className="space-y-2 rounded-xl border border-line p-4 text-sm"><h3 className="font-semibold">Recorded supplier payment</h3><p>Payment method: {supplierPaymentMethod(purchase)}</p>{purchase.paid_at && <p>Payment date: {dateLabel(purchase.paid_at)}</p>}{purchase.payment_reference && <p className="break-words">Payment reference: {purchase.payment_reference}</p>}</section>}{canVoid && purchase.status !== "voided" && <button disabled={busy} className="text-sm font-semibold text-red-600" onClick={() => { const reason = window.prompt("Reason for voiding this bill (and its recorded payment if paid):"); if (reason?.trim()) void run(() => api.post(`/purchases/${purchase._id}/void`, { property_id: propertyId, reason: reason.trim() })); }}>Void bill</button>}{error && <p role="alert" className="text-sm text-red-600">{error}</p>}</div></Sheet>;
}

export function ExpenseDetails({ propertyId, expense, canVoid, onClose, onSaved }: { propertyId: string; expense: BackendExpense; canVoid: boolean; onClose: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  return <Sheet title={expense.expense_no} subtitle={expense.expense_type} onClose={() => { if (!busy) onClose(); }}><div className="space-y-4"><Status value={expense.status} /><p className="text-3xl font-bold">{money(expense.amount, expense.currency)}</p><p className="text-sm text-slate-500">{dateLabel(expense.expense_date)} · Paid using {pretty(expense.paid_using)}</p><p className="whitespace-pre-wrap">{expense.description}</p>{expense.remark && <p className="text-sm text-slate-500">{expense.remark}</p>}{canVoid && !expense.cash_request_id && expense.status !== "voided" && <button disabled={busy} className="rounded-xl border border-red-300 px-4 py-2 text-sm font-semibold text-red-600" onClick={() => { const reason = window.prompt("Why are you voiding this expense?"); if (!reason?.trim() || busy) return; setBusy(true); void api.post(`/expenses/${expense._id}/void`, { property_id: propertyId, reason: reason.trim() }).then(onSaved).catch(failure => setError(getApiErrorMessage(failure, "Could not void expense."))).finally(() => setBusy(false)); }}>Void expense</button>}{error && <p role="alert" className="text-sm text-red-600">{error}</p>}</div></Sheet>;
}
