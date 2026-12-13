import type { FinancialTarget } from "@/app/lib/financial-targets-api";
import type { BackendFinancialTransaction } from "@/app/lib/transactions-api";

export type ProfitLossPeriod = "Monthly" | "Year" | "Today";
export type ProfitLossRow = {
  period: string;
  period_key: string;
  revenue: number;
  expenses: number;
  profit: number;
  target?: number;
};

const sourceTypes = new Set(["invoice", "credit_note", "purchase", "expense"]);
const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function profitLossCurrencies(transactions: BackendFinancialTransaction[], targets: FinancialTarget[]) {
  return [...new Set([
    ...transactions.filter((item) => item.status === "posted" && sourceTypes.has(item.source_type)).map((item) => item.currency),
    ...targets.map((item) => item.currency)
  ])].sort();
}

export function buildProfitLossRows(
  period: ProfitLossPeriod,
  transactions: BackendFinancialTransaction[],
  targets: FinancialTarget[],
  currency: string,
  asOf = new Date().toISOString().slice(0, 10)
): ProfitLossRow[] {
  const rows = baseRows(period, asOf);
  for (const transaction of transactions) {
    if (transaction.status !== "posted" || transaction.currency !== currency || !sourceTypes.has(transaction.source_type)) continue;
    const date = transaction.transaction_date.split("T")[0];
    const key = period === "Year" ? date.slice(0, 4) : period === "Today" ? date : date.slice(0, 7);
    const row = rows.find((item) => item.period_key === key);
    if (!row) continue;
    if (transaction.source_type === "invoice") row.revenue += transaction.amount;
    else if (transaction.source_type === "credit_note") row.revenue -= transaction.amount;
    else row.expenses += transaction.amount;
  }
  for (const target of targets) {
    if (target.currency !== currency) continue;
    const key = period === "Monthly" ? target.month : period === "Year" ? target.month.slice(0, 4) : "";
    const row = rows.find((item) => item.period_key === key);
    if (row) row.target = roundMoney((row.target ?? 0) + target.amount);
  }
  return rows.map((row) => ({
    ...row,
    revenue: roundMoney(row.revenue),
    expenses: roundMoney(row.expenses),
    profit: roundMoney(row.revenue - row.expenses)
  }));
}

function baseRows(period: ProfitLossPeriod, asOf: string): ProfitLossRow[] {
  const today = new Date(asOf + "T00:00:00Z");
  const empty = (label: string, key: string): ProfitLossRow => ({ period: label, period_key: key, revenue: 0, expenses: 0, profit: 0 });
  if (period === "Today") return [empty("Today", asOf)];
  if (period === "Year") return Array.from({ length: 5 }, (_, index) => {
    const year = String(today.getUTCFullYear() - 4 + index);
    return empty(year, year);
  });
  const fiscalStartYear = today.getUTCMonth() >= 6 ? today.getUTCFullYear() : today.getUTCFullYear() - 1;
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(fiscalStartYear, 6 + index, 1));
    return empty(date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }), date.toISOString().slice(0, 7));
  });
}

export function profitLossMoney(value: number, currency: string) {
  return currency + " " + (roundMoney(value) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function summarizeProfitLoss(rows: ProfitLossRow[]) {
  const sum = (value: (row: ProfitLossRow) => number) => roundMoney(rows.reduce((total, row) => total + value(row), 0));
  return {
    revenue: sum((row) => row.revenue),
    expenses: sum((row) => row.expenses),
    profit: sum((row) => row.profit),
    hasTarget: rows.some((row) => row.target !== undefined),
    targetTotal: sum((row) => row.target ?? 0),
    targetedProfit: sum((row) => row.target === undefined ? 0 : row.profit)
  };
}
