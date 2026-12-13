const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const { browserOptions, financialsPage } = require("./fixtures/financials-browser.cjs");

test("receivables, payment confirmation, CSV and transactions preserve the invoice currency", browserOptions, async (t) => {
  const page = await financialsPage(t);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const posts = [];
  const receivables = [
    { invoice_id: "usd", invoice_no: "INV-USD", currency: "USD", invoice_value: 100, paid_amount: 0, balance_due: 100 },
    { invoice_id: "lkr", invoice_no: "INV-LKR", currency: "LKR", invoice_value: 6500, paid_amount: 500, balance_due: 6000 }
  ].map((row) => ({ ...row, _id: row.invoice_id, status: "to_be_paid", invoice_date: "2026-01-01" }));
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    if (request.method() === "POST") {
      posts.push({ pathname, ...request.postDataJSON() });
      return route.fulfill({ status: 409, json: { message: "Payment rejected" } });
    }
    if (pathname === "/api/receivables") return route.fulfill({ json: { receivables, count: 2, total: 2, pages: 1, page: 1 } });
    // Another payment arrived after the list was loaded.
    if (pathname === "/api/invoices/usd") return route.fulfill({ json: {
      invoice: {
        ...receivables[0], status: "partially_paid", grand_total: 100, paid_amount: 25, balance_due: 75,
        billing_snapshot: { name: "Test Guest" }, stay_snapshot: { room_numbers: [] }, line_items: []
      },
      credits: [], payments: [], refunds: [], logs: []
    } });
    if (pathname === "/api/transactions") return route.fulfill({ json: { pages: 1, transactions: [{
      _id: "tx", transaction_no: "TX-1", transaction_date: "2026-01-01", amount: 25, currency: "USD",
      source_type: "payment", room_numbers: [], direction: "in", status: "posted"
    }] } });
    return route.abort();
  });

  await page.goto("http://pms.test/financials/receivables");
  const usd = page.locator("tr").filter({ hasText: "INV-USD" });
  await usd.waitFor();
  const amounts = (row) => row.locator("td").filter({ hasText: /^(USD|LKR) / }).allTextContents();
  assert.deepEqual(await amounts(usd), ["USD 100.00", "USD 0.00", "USD 100.00"]);
  assert.deepEqual(await amounts(page.locator("tr").filter({ hasText: "INV-LKR" })), ["LKR 6,500.00", "LKR 500.00", "LKR 6,000.00"]);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export Excel" }).click()]);
  const csv = fs.readFileSync(await download.path(), "utf8");
  assert.match(csv, /"Currency","INV Value"/);
  assert.match(csv, /"INV-USD".*"USD","100"/);
  assert.match(csv, /"INV-LKR".*"LKR","6500"/);

  await usd.getByRole("button", { name: "Receive" }).click();
  await page.getByText("Balance due USD 75.00").waitFor();
  assert.equal(posts.length, 0);
  const amount = page.getByRole("spinbutton", { name: "Amount (USD)" });
  const submit = page.getByRole("button", { name: /Record Payment/ });
  for (const invalid of ["0", "75.01", "1.999"]) {
    await amount.fill(invalid);
    assert.ok(await submit.isDisabled());
  }
  await amount.fill("12.50");
  await page.getByRole("combobox", { name: "Method" }).selectOption("bank_transfer");
  await page.getByLabel(/Payment receipt/).fill("REF-1");
  await page.getByRole("button", { name: "Record Payment · USD 12.50" }).click();
  await page.getByRole("alert").filter({ hasText: "Payment rejected" }).waitFor();
  assert.equal(await amount.inputValue(), "12.50");
  assert.deepEqual(posts, [{
    pathname: "/api/invoices/usd/payments", property_id: "hotel", currency: "USD",
    amount: 12.5, payment_method: "bank_transfer", payment_reference: "REF-1"
  }]);

  await page.goto("http://pms.test/financials/transactions");
  const payment = page.locator("tr").filter({ hasText: "TX-1" });
  await payment.getByText("USD 25.00").waitFor();
  await payment.getByRole("button", { name: "View" }).click();
  await page.locator("aside").getByText("USD 25.00").waitFor();
  assert.deepEqual(errors, []);
});
