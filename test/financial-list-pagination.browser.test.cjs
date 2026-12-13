const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const { browserOptions, financialsPage } = require("./fixtures/financials-browser.cjs");

const lists = [
  ["receivables", "receivables", "to_be_paid", "paid"],
  ["invoices", "invoices", "issued", "paid"],
  ["credit-notes", "credits", "issued", "draft"],
  ["refunds", "refunds", "completed", "pending"],
  ["withdrawals", "withdrawals", "completed", "pending"]
];

function record(n, status) {
  const number = n ? `MATCH-${n}` : "EXCLUDED";
  const date = n === 201 ? "2026-11-30" : "2026-12-01";
  return {
    _id: number, status, invoice_no: number, invoice_id: number, credit_note_no: number,
    refund_no: number, withdrawal_no: number, currency: "USD", amount: 1, balance_due: 1,
    invoice_date: date, credit_date: date, requested_at: date, money_received_at: date,
    name: "Guest", billing_snapshot: { name: "Guest" }, guest_snapshot: { name: "Guest" },
    paid_to: "Owner", payment_method: "cash", source_account: "cash_on_hand", refund_method: "cash"
  };
}

test("financial lists use filtered server pages, including matches 101 and 201", browserOptions, async (t) => {
  const page = await financialsPage(t);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const button = name => page.getByRole("button", { name, exact: true });
  const range = text => page.getByText(text, { exact: true }).waitFor();
  const size = page.getByRole("combobox", { name: "Rows per page" });
  const search = page.getByPlaceholder(/^Search/);
  const requests = [];
  let removeLast = false, failExport = false;
  await page.route("**/api/**", route => {
    const { pathname, searchParams } = new URL(route.request().url());
    const list = lists.find(([, key]) => pathname === "/api/" + key);
    if (!list) return route.abort();
    const [, key, selected, other] = list;
    const query = Object.fromEntries(searchParams);
    const index = Number(query.page || 1), limit = Math.min(100, Number(query.limit || 20));
    requests.push({ key, ...query });
    if (failExport && limit === 100 && index === 2) return route.fulfill({ status: 500, json: { message: "Export failed" } });
    const matches = Array.from({ length: removeLast ? 201 : 202 }, (_, n) => record(n, n % 2 ? selected : other))
      .filter(row => (!query.status || query.status === "all" || row.status === query.status)
        && row.invoice_no.includes(query.search || "")
        && (!query.date_from || row.invoice_date >= query.date_from)
        && (!query.date_to || row.invoice_date <= query.date_to));
    const rows = matches.slice((index - 1) * limit, index * limit);
    const completed = matches.filter(row => row.status === "completed").length;
    return route.fulfill({ json: {
      total: matches.length, count: rows.length, page: index, pages: Math.max(1, Math.ceil(matches.length / limit)),
      [key]: rows, totals: [{ currency: "USD", count: completed, amount: completed }]
    } });
  });

  for (const [path, key, status] of lists) {
    await t.test(path, async () => {
      removeLast = false;
      await page.goto("http://pms.test/financials/" + path);
      if (key === "receivables") {
        await range("1-10 of 101");
        await button("All").click();
      }
      await range("1-10 of 202");
      await button("Last page").click();
      await range("201-202 of 202");
      await search.fill(" MATCH- ");
      await range("1-10 of 201");
      await button("Last page").click();
      await range("201-201 of 201");
      assert.equal(await page.locator("tbody tr").count(), 1);
      assert.equal(await page.locator("tbody td").first().textContent(), "MATCH-201");
      assert.ok(await button("Next page").isDisabled());
      assert.equal(requests.at(-1).page, "21");
      await size.selectOption("50");
      await range("1-50 of 201");
      await button("Last page").click();
      await range("201-201 of 201");
      if (key === "receivables") {
        const [download] = await Promise.all([page.waitForEvent("download"), button("Export Excel").click()]);
        const lines = fs.readFileSync(await download.path(), "utf8").trim().split("\n");
        assert.equal(lines.length, 202);
        assert.deepEqual(lines.slice(1).map(line => line.split(",")[0]), Array.from({ length: 201 }, (_, i) => `"MATCH-${i + 1}"`));
        await button("To be Paid").click();
      } else {
        await page.getByRole("combobox", { name: "Status", exact: true }).selectOption(status);
      }
      await range("1-50 of 101");
      await button("Next page").click();
      await range("51-100 of 101");
      await button("Next page").click();
      await range("101-101 of 101");
      assert.equal(await page.locator("tbody td").first().textContent(), "MATCH-201");
      assert.deepEqual(requests.at(-1), { key, property_id: "hotel", status, search: "MATCH-", page: "3", limit: "50" });
      if (key === "withdrawals") await page.getByText("USD 101.00", { exact: true }).waitFor();
      await page.getByLabel("From", { exact: true }).fill("2026-12-01");
      await range("1-50 of 100");
      await button("Next page").click();
      await range("51-100 of 100");
      assert.equal(requests.at(-1).date_from, "2026-12-01");
      await button("Clear dates").click();
      await range("1-50 of 101");
      await button("Last page").click();
      await range("101-101 of 101");
      removeLast = true;
      await button("Refresh").click();
      await range("51-100 of 100");
      await button("Previous page").click();
      await range("1-50 of 100");
      await search.fill("NO MATCH");
      await range("0-0 of 0");
      assert.ok(await button("Last page").isDisabled());
    });
  }

  await t.test("new searches supersede slow responses and a failed page can be retried", async () => {
    removeLast = false;
    await page.goto("http://pms.test/financials/invoices");
    await range("1-10 of 202");
    const slow = url => url.pathname === "/api/invoices" && url.searchParams.get("search") === "EXCLUDED";
    const held = Promise.withResolvers();
    await page.route(slow, route => held.resolve(route), { times: 1 });
    await search.fill("EXCLUDED");
    const route = await held.promise;
    await search.fill("MATCH-");
    await range("1-10 of 201");
    await route.fallback();
    await size.selectOption("100");
    await range("1-100 of 201");

    const pageTwo = url => url.pathname === "/api/invoices" && url.searchParams.get("page") === "2";
    await page.route(pageTwo, route => route.fulfill({ status: 500, json: { message: "Page unavailable" } }), { times: 1 });
    await button("Next page").click();
    await page.getByRole("alert").filter({ hasText: "Page unavailable" }).waitFor();
    assert.equal(await page.getByText(/No invoices match/).count(), 0);
    await button("Refresh").click();
    await range("101-200 of 201");
    assert.equal(await page.locator("tbody td").first().textContent(), "MATCH-101");
    await button("First page").click();
    await range("1-100 of 201");
  });

  await t.test("a failed export never downloads a partial file", async () => {
    removeLast = false;
    failExport = true;
    const downloads = [];
    page.on("download", download => downloads.push(download));
    await page.goto("http://pms.test/financials/receivables");
    await range("1-10 of 101");
    await page.getByLabel("To", { exact: true }).fill("2026-12-01");
    await range("1-10 of 101");
    await button("Export Excel").click();
    await page.locator("#toast").filter({ hasText: /failed|could not|retry/i }).waitFor();
    assert.equal(downloads.length, 0);
    assert.ok(await button("Export Excel").isEnabled());
    assert.equal(requests.at(-1).date_to, "2026-12-01");
    assert.equal(requests.at(-1).status, "to_be_paid");
    failExport = false;
    const [download] = await Promise.all([page.waitForEvent("download"), button("Export Excel").click()]);
    const rows = fs.readFileSync(await download.path(), "utf8").trim().split("\n").slice(1);
    assert.equal(rows.length, 101);
    assert.match(rows.at(-1), /^"MATCH-201"/);
  });

  await t.test("reservation invoice pages retain the booking ID", async () => {
    await page.goto("http://pms.test/reservation");
    await range("1-10 of 202");
    await button("Last page").click();
    await range("201-202 of 202");
    assert.equal(requests.at(-1).reservation_id, "booking");
    await page.getByText("MATCH-201", { exact: true }).waitFor();
  });
  assert.deepEqual(errors, []);
});
