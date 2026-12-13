const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const filename = path.resolve(__dirname, "../app/components/modules/financials/profit-loss-data.ts");
const loaded = new Module(filename, module);
loaded._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText, filename);
const { buildProfitLossRows, profitLossCurrencies, profitLossMoney, summarizeProfitLoss } = loaded.exports;
const asOf = "2026-12-13";
const transaction = (currency, amount, source_type = "invoice", overrides = {}) => ({
  currency, amount, source_type, status: "posted", transaction_date: asOf, ...overrides
});
const target = (currency, amount, month = "2026-12") => ({ currency, amount, month });
const rows = (currency, transactions, targets = [], period = "Monthly", date = asOf) =>
  buildProfitLossRows(period, transactions, targets, currency, date);

test("LKR 6,500 and USD 100 stay separate in every report period", () => {
  const transactions = [transaction("LKR", 6500), transaction("USD", 100)];
  for (const period of ["Monthly", "Year", "Today"]) {
    assert.equal(summarizeProfitLoss(rows("LKR", transactions, [], period)).revenue, 6500);
    assert.equal(summarizeProfitLoss(rows("USD", transactions, [], period)).revenue, 100);
  }
});

test("credits, purchases and expenses affect only their own currency", () => {
  const transactions = [
    transaction("LKR", 6500), transaction("USD", 100.25),
    transaction("LKR", 500, "credit_note"), transaction("USD", 10.25, "credit_note"),
    transaction("LKR", 1000, "purchase"), transaction("USD", 20.50, "purchase"),
    transaction("LKR", 200, "expense"), transaction("USD", 5.25, "expense")
  ];
  const lkr = summarizeProfitLoss(rows("LKR", transactions));
  const usd = summarizeProfitLoss(rows("USD", transactions));
  assert.deepEqual([lkr.revenue, lkr.expenses, lkr.profit], [6000, 1200, 4800]);
  assert.deepEqual([usd.revenue, usd.expenses, usd.profit], [90, 25.75, 64.25]);
});

test("cash settlements, pending and voided entries do not change profit", () => {
  const transactions = [
    transaction("USD", 100),
    ...["payment", "refund", "supplier_payment", "withdrawal", "money_request", "money_request_return"]
      .map((type) => transaction("USD", 900, type)),
    transaction("USD", 1000, "invoice", { status: "voided" }),
    transaction("USD", 1000, "invoice", { status: "pending" })
  ];
  const total = summarizeProfitLoss(rows("USD", transactions));
  assert.deepEqual([total.revenue, total.expenses, total.profit], [100, 0, 100]);
});

test("same-month targets are scoped to currency and annual targets add within that currency", () => {
  const targets = [target("LKR", 5000), target("USD", 80), target("USD", 20, "2026-11"), target("USD", 999, "2025-12")];
  const month = rows("USD", [], targets).find((row) => row.period_key === "2026-12");
  assert.equal(month.target, 80);
  assert.equal(rows("LKR", [], targets).find((row) => row.period_key === "2026-12").target, 5000);
  assert.equal(rows("USD", [], targets, "Year").find((row) => row.period_key === "2026").target, 100);
  assert.equal(rows("USD", [], targets, "Today")[0].target, undefined);
});

test("currency choices include saved targets and exclude settlement-only and voided currencies", () => {
  assert.deepEqual(profitLossCurrencies([
    transaction("USD", 100), transaction("LKR", 6500), transaction("USD", 10, "expense"),
    transaction("GBP", 50, "payment"), transaction("JPY", 50, "invoice", { status: "voided" })
  ], [target("EUR", 80)]), ["EUR", "LKR", "USD"]);
});

test("currency amounts and totals retain cents without floating point artifacts", () => {
  const data = rows("USD", [
    transaction("USD", 0.1, "invoice", { transaction_date: "2026-11-01" }),
    transaction("USD", 0.2), transaction("USD", 0.1, "expense"), transaction("USD", 0.2, "expense")
  ]);
  const total = summarizeProfitLoss(data);
  assert.equal(total.revenue, 0.3);
  assert.equal(total.expenses, 0.3);
  assert.equal(total.profit, 0);
  assert.equal(profitLossMoney(100.25, "USD"), "USD 100.25");
  assert.equal(profitLossMoney(-1.25, "EUR"), "EUR -1.25");
});

test("target achievement includes only periods with a target in that currency", () => {
  const total = summarizeProfitLoss(rows("USD", [
    transaction("USD", 100), transaction("USD", 1000, "invoice", { transaction_date: "2026-11-01" })
  ], [target("USD", 80), target("LKR", 999, "2026-11")]));
  assert.equal(total.profit, 1100);
  assert.equal(total.targetedProfit, 100);
  assert.equal(total.targetTotal, 80);
});

test("fiscal-month, year and daily ranges exclude out-of-period amounts", () => {
  const transactions = [
    transaction("USD", 100),
    transaction("USD", 10, "invoice", { transaction_date: "2026-12-12" }),
    transaction("USD", 1000, "invoice", { transaction_date: "2026-06-30" }),
    transaction("USD", 5000, "invoice", { transaction_date: "2021-12-13" })
  ];
  assert.equal(summarizeProfitLoss(rows("USD", transactions)).revenue, 110);
  assert.equal(summarizeProfitLoss(rows("USD", transactions, [], "Today")).revenue, 100);
  assert.equal(summarizeProfitLoss(rows("USD", transactions, [], "Year")).revenue, 1110);
  assert.equal(summarizeProfitLoss(rows("EUR", transactions)).revenue, 0);
});
