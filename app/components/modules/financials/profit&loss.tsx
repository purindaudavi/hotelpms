"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";
import { CalendarDays, Download, Target as TargetIcon, Trash2, X } from "lucide-react";
import { usePropertyAccess } from "@/app/components/property-access-gate";
import { initialPropertyCurrencies } from "@/app/lib/currency-repository";
import { buildProfitLossRows, profitLossCurrencies, profitLossMoney, summarizeProfitLoss, type ProfitLossPeriod, type ProfitLossRow } from "./profit-loss-data";
import {
  Area,
  AreaChart,
  Bar,
  ComposedChart,
  CartesianGrid,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
  XAxis,
  YAxis
} from "recharts";
import {
  getTransactionsApiErrorMessage,
  listAllFinancialTransactions,
  type BackendFinancialTransaction
} from "@/app/lib/transactions-api";
import {
  getFinancialTargetsApiErrorMessage,
  listFinancialTargets,
  removeFinancialTarget,
  saveFinancialTarget,
  type FinancialTarget
} from "@/app/lib/financial-targets-api";

type ProfitLossView = "Chart" | "Table";
type ChartMode = "Area" | "Bar";

type ProfitLossPageProps = {
  propertyId: string;
  setToast: (message: string) => void;
};

export function ProfitLossPage(props: ProfitLossPageProps) {
  return <ProfitLossReport key={props.propertyId} {...props} />;
}

function ProfitLossReport({ propertyId, setToast }: ProfitLossPageProps) {
  const finance = usePropertyAccess().role === "finance";
  const [period, setPeriod] = useState<ProfitLossPeriod>("Monthly");
  const [view, setView] = useState<ProfitLossView>("Chart");
  const [chartMode, setChartMode] = useState<ChartMode>("Area");
  const [filterOpen, setFilterOpen] = useState(false);
  const [transactions, setTransactions] = useState<BackendFinancialTransaction[]>([]);
  const [targets, setTargets] = useState<FinancialTarget[]>([]);
  const [selectedCurrency, setSelectedCurrency] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [targetOpen, setTargetOpen] = useState(false);
  const [targetMonth, setTargetMonth] = useState(currentMonth());
  const [targetAmount, setTargetAmount] = useState("");
  const [targetSaving, setTargetSaving] = useState(false);
  const [targetError, setTargetError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    Promise.all([
      listAllFinancialTransactions(propertyId).catch((error) => { throw new Error(getTransactionsApiErrorMessage(error)); }),
      listFinancialTargets(propertyId).catch((error) => { throw new Error(getFinancialTargetsApiErrorMessage(error)); })
    ]).then(([savedTransactions, savedTargets]) => {
      if (active) { setTransactions(savedTransactions); setTargets(savedTargets); }
    }).catch((error: Error) => {
      if (active) { setLoadError(error.message); setToast(error.message); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [propertyId, setToast, loadAttempt]);

  const availableCurrencies = useMemo(() => profitLossCurrencies(transactions, targets), [transactions, targets]);
  const currency = selectedCurrency || availableCurrencies[0] || "LKR";
  const currencyOptions = [...new Set([...availableCurrencies, ...initialPropertyCurrencies.map((item) => item.code), currency])].sort();
  const rows = useMemo(
    () => buildProfitLossRows(period, transactions, targets, currency),
    [period, transactions, targets, currency]
  );
  const totals = useMemo(() => summarizeProfitLoss(rows), [rows]);
  const { targetTotal, hasTarget, targetedProfit } = totals;

  function openTargetDialog(month = currentMonth()) {
    if (finance) return;
    const saved = targets.find((target) => target.month === month && target.currency === currency);
    setTargetMonth(month);
    setTargetAmount(saved ? String(saved.amount) : "");
    setTargetError("");
    setTargetOpen(true);
  }

  function changeTargetMonth(month: string) {
    const saved = targets.find((target) => target.month === month && target.currency === currency);
    setTargetMonth(month);
    setTargetAmount(saved ? String(saved.amount) : "");
    setTargetError("");
  }

  async function submitTarget(event: FormEvent) {
    event.preventDefault();
    if (finance || targetSaving) return;
    const amount = Number(targetAmount);
    if (!Number.isFinite(amount) || amount < 0) {
      setTargetError("Enter a valid target amount of zero or greater.");
      return;
    }
    setTargetSaving(true);
    setTargetError("");
    try {
      const result = await saveFinancialTarget(propertyId, targetMonth, amount, currency);
      setTargets((current) => [...current.filter((target) => !(target.month === result.target.month && target.currency === result.target.currency)), result.target].sort((left, right) => left.month.localeCompare(right.month)));
      setToast(result.message);
      setTargetOpen(false);
    } catch (error) {
      setTargetError(getFinancialTargetsApiErrorMessage(error));
    } finally {
      setTargetSaving(false);
    }
  }

  async function deleteTarget() {
    if (finance || targetSaving) return;
    setTargetSaving(true);
    setTargetError("");
    try {
      const result = await removeFinancialTarget(propertyId, targetMonth, currency);
      setTargets((current) => current.filter((target) => !(target.month === targetMonth && target.currency === currency)));
      setToast(result.message);
      setTargetOpen(false);
    } catch (error) {
      setTargetError(getFinancialTargetsApiErrorMessage(error));
    } finally {
      setTargetSaving(false);
    }
  }

  function exportRows() {
    const csv = [
      ["Period", "Currency", "Revenue", "Expenses", "Profit", "Net Profit Target", "Variance", "Achievement"],
      ...rows.map((row) => [row.period, currency, row.revenue, row.expenses, row.profit, row.target ?? "", row.target === undefined ? "" : row.profit - row.target, row.target === undefined ? "" : percentage(row.profit, row.target)]),
      ["Total", currency, totals.revenue, totals.expenses, totals.profit, hasTarget ? targetTotal : "", hasTarget ? targetedProfit - targetTotal : "", hasTarget ? percentage(targetedProfit, targetTotal) : ""]
    ]
      .map((row) => row.map((cell) => JSON.stringify(typeof cell === "number" ? cell.toFixed(2) : String(cell))).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "profit-and-loss.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    setToast("Profit & Loss exported");
  }

  if (loading) return <main className="pms-page pms-card-stack"><h2 className="text-2xl font-semibold">Profit &amp; Loss</h2><p role="status">Loading Profit &amp; Loss...</p></main>;
  if (loadError) return <main className="pms-page pms-card-stack"><h2 className="text-2xl font-semibold">Profit &amp; Loss</h2><p role="alert" className="text-sm text-red-700">{loadError}</p><Button onClick={() => setLoadAttempt((value) => value + 1)}>Retry</Button></main>;

  return (
    <main className="pms-page pms-card-stack">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold">Profit & Loss</h2>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm font-semibold">
            Currency
            <select aria-label="Profit & Loss currency" value={currency} onChange={(event) => setSelectedCurrency(event.target.value)} className="focus-ring h-11 rounded-md border border-line bg-white px-3">
              {currencyOptions.map((code) => <option key={code} value={code}>{code}</option>)}
            </select>
          </label>
          <Button disabled={finance} onClick={() => openTargetDialog()}>
            <TargetIcon className="h-4 w-4" />
            Set Target
          </Button>
          <Button onClick={() => setFilterOpen((value) => !value)}>
            <CalendarDays className="h-4 w-4" />
            Filter
          </Button>
          <Button onClick={exportRows}>
            <Download className="h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      <p className="text-sm text-slate-500">Showing {currency} amounts. Each currency is calculated separately, with no exchange-rate conversion.</p>

      {filterOpen ? (
        <form className="rounded-lg border border-line bg-white p-4 text-sm text-slate-500 shadow-sm" onSubmit={(event: FormEvent) => event.preventDefault()}>
          Profit &amp; Loss uses posted Cloud ledger entries. Voided entries and cash-settlement entries are excluded.
        </form>
      ) : null}

      <div className="grid pms-card-grid md:grid-cols-2 xl:grid-cols-4">
        <SummaryCard title="Revenue" value={totals.revenue} currency={currency} />
        <SummaryCard title="Expenses" value={totals.expenses} currency={currency} />
        <SummaryCard title="Profit" value={totals.profit} currency={currency} />
        <SummaryCard
          title="Net Profit Target"
          value={hasTarget ? targetTotal : "Not set"}
          currency={currency}
          detail={hasTarget ? targetResult(targetedProfit, targetTotal, currency) : "Set monthly targets to track performance"}
        />
      </div>

      <section className="rounded-lg border border-line bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-2xl font-semibold">Profit & Loss</h3>
            <p className="text-sm text-slate-500">Financial overview</p>
          </div>
          <select
            aria-label="Profit & Loss period"
            value={period}
            onChange={(event) => setPeriod(event.target.value as ProfitLossPeriod)}
            className="focus-ring h-12 min-w-[210px] rounded-md border border-line bg-white px-4 text-sm"
          >
            <option>Monthly</option>
            <option>Year</option>
            <option>Today</option>
          </select>
        </div>

        <Segmented
          value={view}
          options={["Chart", "Table"]}
          onChange={(value) => setView(value as ProfitLossView)}
          className="mt-7"
        />

        {view === "Chart" ? (
          <div className="mt-5 rounded-lg border border-line p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-2xl font-semibold">Profit & Loss</h3>
                <p className="text-sm text-slate-500">Financial performance overview · {currency}</p>
              </div>
              <Segmented value={chartMode} options={["Area", "Bar"]} onChange={(value) => setChartMode(value as ChartMode)} compact />
            </div>
            <ProfitLossChart rows={rows} mode={chartMode} currency={currency} />
          </div>
        ) : (
          <ProfitLossTable rows={rows} totals={totals} currency={currency} />
        )}
      </section>

      {targetOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setTargetOpen(false); }}>
          <form onSubmit={submitTarget} role="dialog" aria-modal="true" aria-labelledby="target-dialog-title" className="w-full max-w-md rounded-xl border border-line bg-white p-6 shadow-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="target-dialog-title" className="text-xl font-semibold">Set Net Profit Target</h3>
                <p className="mt-1 text-sm text-slate-500">Save the expected {currency} net profit for one month.</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setTargetOpen(false)} className="grid h-9 w-9 place-items-center rounded-md border border-line text-slate-600 hover:bg-slate-50"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-5 grid gap-4">
              <label className="grid gap-1.5 text-sm font-semibold">Month<input type="month" required disabled={targetSaving} value={targetMonth} onChange={(event) => changeTargetMonth(event.target.value)} className="focus-ring h-11 rounded-md border border-line bg-white px-3 font-normal" /></label>
              <label className="grid gap-1.5 text-sm font-semibold">Net profit target ({currency})<input type="number" required min="0" step="0.01" disabled={targetSaving} value={targetAmount} onChange={(event) => setTargetAmount(event.target.value)} placeholder="Example: 60000" className="focus-ring h-11 rounded-md border border-line bg-white px-3 font-normal" /></label>
              {targetError && <p role="alert" className="text-sm text-red-700">{targetError}</p>}
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <div>{targets.some((target) => target.month === targetMonth && target.currency === currency) ? <button type="button" disabled={targetSaving} onClick={() => void deleteTarget()} className="inline-flex h-10 items-center gap-2 rounded-md border border-red-300 px-3 text-sm font-semibold text-red-600 disabled:opacity-50"><Trash2 className="h-4 w-4" />Remove target</button> : null}</div>
              <div className="flex gap-2">
                <button type="button" disabled={targetSaving} onClick={() => setTargetOpen(false)} className="h-10 rounded-md border border-line px-4 text-sm font-semibold text-slate-700">Cancel</button>
                <button type="submit" disabled={targetSaving} className="dashboard-date-apply h-10 rounded-md bg-ink px-4 text-sm font-semibold text-white disabled:opacity-50">{targetSaving ? "Saving..." : "Save Target"}</button>
              </div>
            </div>
          </form>
        </div>
      ) : null}
    </main>
  );
}

function SummaryCard({ title, value, detail, currency }: { title: string; value: number | string; detail?: string; currency: string }) {
  return (
    <section className="rounded-lg border border-line bg-white p-6 shadow-sm">
      <p className="font-semibold">{title}</p>
      <p className="mt-4 text-3xl font-bold">{typeof value === "number" ? profitLossMoney(value, currency) : value}</p>
      {detail ? <p className="mt-2 text-sm text-slate-500">{detail}</p> : null}
    </section>
  );
}

const profitLossColors = { revenue: "#10b981", profit: "#6366f1", target: "#f43f5e" };

function ProfitLossChart({ rows, mode, currency }: { rows: ProfitLossRow[]; mode: ChartMode; currency: string }) {
  const targets = rows.flatMap((row) => row.target === undefined ? [] : [row.target]);
  const hasTarget = targets.length > 0;
  const maxValue = Math.max(1, ...rows.flatMap((row) => [row.revenue, row.profit]), ...targets);
  const scale = 10 ** Math.floor(Math.log10(maxValue));
  const domainMax = Math.ceil(maxValue / scale) * scale;
  const domainMin = Math.min(0, ...rows.flatMap((row) => [row.revenue, row.profit]));
  const formatTick = (value: number) => profitLossMoney(value, currency);
  const chartMargin = { top: 12, right: 24, left: 24, bottom: 8 };
  const renderTooltip = ({ active, activeIndex }: Pick<TooltipContentProps, "active" | "activeIndex">) => {
    const row = activeIndex == null ? undefined : rows[Number(activeIndex)];
    return active && row ? <ProfitLossTooltip row={row} currency={currency} /> : null;
  };

  if (mode === "Bar") {
    return (
      <div className="h-[360px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={chartMargin}>
            <CartesianGrid stroke="#d4d4d8" strokeDasharray="4 4" vertical={false} />
            <XAxis dataKey="period" tickLine={false} axisLine={{ stroke: "#8b8b8b" }} tick={{ fill: "#64748b", fontSize: 14 }} />
            <YAxis width={100} domain={[domainMin, domainMax]} tickFormatter={formatTick} tickLine={false} axisLine={{ stroke: "#8b8b8b" }} tick={{ fill: "#64748b", fontSize: 13 }} />
            <Tooltip cursor={{ fill: "#e5e7eb", opacity: 0.65 }} isAnimationActive={false} content={renderTooltip} />
            <Legend />
            <Bar dataKey="revenue" name="Revenue" fill={profitLossColors.revenue} radius={[4, 4, 0, 0]} barSize={18} />
            <Bar dataKey="profit" name="Profit" fill={profitLossColors.profit} radius={[4, 4, 0, 0]} barSize={18} />
            {hasTarget ? <Line type="monotone" dataKey="target" name="Net profit target" stroke={profitLossColors.target} strokeWidth={2} connectNulls dot={{ r: 4, fill: profitLossColors.target }} /> : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className="h-[360px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={chartMargin}>
          <CartesianGrid stroke="#d4d4d8" strokeDasharray="4 4" vertical={false} />
          <XAxis dataKey="period" tickLine={false} axisLine={{ stroke: "#8b8b8b" }} tick={{ fill: "#64748b", fontSize: 14 }} />
          <YAxis width={100} domain={[domainMin, domainMax]} tickFormatter={formatTick} tickLine={false} axisLine={{ stroke: "#8b8b8b" }} tick={{ fill: "#64748b", fontSize: 13 }} />
          <Tooltip cursor={{ stroke: "#a3a3a3", strokeWidth: 1 }} isAnimationActive={false} content={renderTooltip} />
          <Legend />
          <Area type="monotone" dataKey="profit" name="Profit" stroke={profitLossColors.profit} strokeWidth={2} fill="#706b8d" fillOpacity={0.28} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} />
          <Line type="monotone" dataKey="revenue" name="Revenue" stroke={profitLossColors.revenue} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} />
          {hasTarget ? <Line type="monotone" dataKey="target" name="Net profit target" stroke={profitLossColors.target} strokeWidth={2} connectNulls dot={{ r: 4, fill: profitLossColors.target }} /> : null}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function ProfitLossTooltip({ row, currency }: { row: ProfitLossRow; currency: string }) {
  return (
    <div className="rounded-xl border border-line bg-white px-4 py-3 text-sm text-slate-600 shadow-lg" role="status">
      <p className="font-medium">{row.period}</p>
      <p className="my-0.5 text-2xl font-semibold tabular-nums text-ink">{profitLossMoney(row.profit, currency)}</p>
      <p className="flex items-center gap-1.5">
        <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: profitLossColors.profit }} />
        Profit
      </p>
      <dl className="mt-2 space-y-1 border-t border-line pt-2 tabular-nums">
        <div className="flex items-center justify-between gap-3">
          <dt className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: profitLossColors.revenue }} />
            Revenue
          </dt>
          <dd className="font-semibold text-ink">{profitLossMoney(row.revenue, currency)}</dd>
        </div>
        {row.target !== undefined && (
          <div className="flex items-center justify-between gap-3">
            <dt className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: profitLossColors.target }} />
              Net profit target
            </dt>
            <dd className="font-semibold text-ink">{profitLossMoney(row.target, currency)}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function ProfitLossTable({ rows, totals, currency }: { rows: ProfitLossRow[]; totals: { revenue: number; expenses: number; profit: number }; currency: string }) {
  const { targetTotal, hasTarget, targetedProfit } = summarizeProfitLoss(rows);
  return (
    <div className="mt-5 overflow-x-auto">
      <table className="min-w-[840px] w-full border border-line text-left text-sm">
        <thead>
          <tr className="border-b border-line">
            {["Period", "Revenue", "Expenses", "Profit", "Target", "Variance", "Achievement"].map((heading, index) => (
              <th key={heading} className={`px-4 py-3 text-lg font-semibold ${index ? "text-right" : ""}`}>{heading}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.period} className="border-b border-line">
              <td className="px-4 py-3 text-base">{row.period}</td>
              <td className="px-4 py-3 text-right text-base">{profitLossMoney(row.revenue, currency)}</td>
              <td className="px-4 py-3 text-right text-base">{profitLossMoney(row.expenses, currency)}</td>
              <td className="px-4 py-3 text-right text-base">{profitLossMoney(row.profit, currency)}</td>
              <td className="px-4 py-3 text-right text-base">{row.target === undefined ? "—" : profitLossMoney(row.target, currency)}</td>
              <td className="px-4 py-3 text-right text-base">{row.target === undefined ? "—" : profitLossMoney(row.profit - row.target, currency)}</td>
              <td className="px-4 py-3 text-right text-base">{row.target === undefined ? "—" : percentage(row.profit, row.target)}</td>
            </tr>
          ))}
          <tr>
            <td className="px-4 py-3 text-base font-bold">Total</td>
            <td className="px-4 py-3 text-right text-base font-bold">{profitLossMoney(totals.revenue, currency)}</td>
            <td className="px-4 py-3 text-right text-base font-bold">{profitLossMoney(totals.expenses, currency)}</td>
            <td className="px-4 py-3 text-right text-base font-bold">{profitLossMoney(totals.profit, currency)}</td>
            <td className="px-4 py-3 text-right text-base font-bold">{hasTarget ? profitLossMoney(targetTotal, currency) : "—"}</td>
            <td className="px-4 py-3 text-right text-base font-bold">{hasTarget ? profitLossMoney(targetedProfit - targetTotal, currency) : "—"}</td>
            <td className="px-4 py-3 text-right text-base font-bold">{hasTarget ? percentage(targetedProfit, targetTotal) : "—"}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Segmented({
  value,
  options,
  onChange,
  compact = false,
  className = ""
}: {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={`flex rounded-lg bg-slate-100 p-1 ${className}`}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          className={`flex-1 rounded-md font-semibold transition ${
            compact ? "px-5 py-2 text-sm" : "px-5 py-3 text-base"
          } ${value === option ? "bg-white text-ink shadow-sm" : "text-slate-500 hover:text-ink"}`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

function Button({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="inline-flex h-11 items-center gap-2 rounded-md border border-line bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
      {children}
    </button>
  );
}

function currentDate() { return new Date().toISOString().slice(0, 10); }
function currentMonth() { return currentDate().slice(0, 7); }
function percentage(value: number, target: number) { return target > 0 ? `${(value / target * 100).toFixed(1)}%` : value >= 0 ? "100.0%" : "0.0%"; }
function targetResult(profit: number, target: number, currency: string) {
  const difference = profit - target;
  return `${percentage(profit, target)} achieved · ${profitLossMoney(Math.abs(difference), currency)} ${difference >= 0 ? "above" : "below"} target`;
}
