const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

async function buildFixture(outputPath) {
  const webpack = require("next/dist/compiled/webpack/webpack");
  webpack.init();
  const root = path.resolve(__dirname, "..");
  const compiler = webpack.webpack({
    mode: "development", context: root, devtool: false,
    entry: path.join(__dirname, "fixtures/profit-loss.tsx"),
    output: { path: outputPath, filename: "bundle.js" },
    resolve: { extensions: [".tsx", ".ts", ".js"], alias: { "@": root, "lucide-react": require.resolve("lucide-react") } },
    module: { rules: [{
      test: /\.tsx?$/, exclude: /node_modules/,
      loader: path.join(__dirname, "fixtures/source-inspector-transpile.cjs"),
      options: { typescript: require.resolve("typescript") }
    }] },
    plugins: [
      new webpack.webpack.ProvidePlugin({ process: require.resolve("next/dist/compiled/process") }),
      new webpack.webpack.DefinePlugin({ "process.env.NEXT_PUBLIC_API_URL": JSON.stringify("/api") })
    ]
  });
  await new Promise((resolve, reject) => compiler.run((error, stats) => compiler.close(() => {
    if (error) return reject(error);
    if (stats.hasErrors()) return reject(new Error(stats.toString("errors-warnings")));
    resolve();
  })));
}

test("new Financials P&L switches currency across totals, chart, table, targets and CSV", {
  skip: !(process.env.PLAYWRIGHT_MODULE && process.env.BROWSER_EXECUTABLE)
    && "Set PLAYWRIGHT_MODULE and BROWSER_EXECUTABLE to run browser tests.",
  timeout: 60_000
}, async (t) => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "pms-profit-loss-test-"));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(output)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(output).startsWith("pms-profit-loss-test-"));
    fs.rmSync(output, { recursive: true, force: true });
  });
  await buildFixture(output);
  const browser = await require(process.env.PLAYWRIGHT_MODULE).chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE, headless: true
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (error) => { errors.push(error.message); t.diagnostic(error.stack); });
  const date = new Date().toISOString().slice(0, 10), month = date.slice(0, 7);
  const transaction = (currency, amount, source_type = "invoice") => ({
    _id: currency + source_type, property_id: "hotel", transaction_date: date,
    transaction_no: "TX-" + currency + source_type, source_type, source_id: "", source_number: "",
    amount, currency, status: "posted", room_numbers: [], direction: "non_cash", accounting_effect: "increase"
  });
  const transactions = [
    transaction("LKR", 6500), transaction("USD", 100), transaction("USD", 10, "credit_note"),
    transaction("USD", 25, "expense"), transaction("LKR", 300, "purchase"), transaction("USD", 100, "payment")
  ];
  let targets = [
    { _id: "tlkr", month, currency: "LKR", amount: 6000 },
    { _id: "tusd", month, currency: "USD", amount: 90 }
  ];
  const writes = [];
  let rejectTarget = false, rejectLoad = false;
  await page.route("**/*", (route) => {
    const request = route.request(), url = new URL(request.url()), pathname = url.pathname;
    if (request.isNavigationRequest()) return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:14px Arial}.h-\\[360px\\]{height:360px}button,select,input{margin:4px;padding:6px}svg:not(.recharts-surface){max-width:24px;max-height:24px}</style><div id="root"></div><script src="/bundle.js"></script>'
    });
    if (pathname === "/bundle.js") return route.fulfill({ contentType: "application/javascript; charset=utf-8", path: path.join(output, "bundle.js") });
    if (pathname.startsWith("/api/financial-targets")) {
      if (request.method() === "GET") {
        assert.equal(url.searchParams.get("currency"), null, "load targets for every currency");
        if (rejectLoad) { rejectLoad = false; return route.fulfill({ status: 503, json: { message: "Targets unavailable" } }); }
        return route.fulfill({ json: { targets } });
      }
      if (request.method() === "PUT") {
        const body = request.postDataJSON();
        writes.push({ method: "PUT", pathname, ...body });
        if (rejectTarget) { rejectTarget = false; return route.fulfill({ status: 503, json: { message: "Target save failed" } }); }
        const target = { _id: "saved-" + body.currency, month: pathname.split("/").pop(), ...body };
        targets = [...targets.filter((item) => !(item.month === target.month && item.currency === target.currency)), target];
        return route.fulfill({ json: { message: "Target saved", target } });
      }
      writes.push({ method: request.method(), pathname, currency: url.searchParams.get("currency") });
      targets = targets.filter((item) => !(item.month === pathname.split("/").pop() && item.currency === url.searchParams.get("currency")));
      return route.fulfill({ json: { message: "Target removed" } });
    }
    const key = pathname.split("/").pop();
    if (["invoices", "credits", "refunds", "withdrawals", "purchases", "expenses", "transactions"].includes(key)) {
      return route.fulfill({ json: { [key]: key === "transactions" ? transactions : [], pages: 1 } });
    }
    if (pathname.endsWith("/pending-stay-extensions")) return route.fulfill({ json: { extensions: [] } });
    return route.abort();
  });
  await page.goto("http://pms.test/properties/hotel/financials-2");
  await page.getByRole("tab", { name: "Summary", exact: true }).click();
  await page.getByRole("button", { name: "Show existing Profit & Loss report" }).click();
  const report = page.locator("main").filter({ has: page.getByRole("heading", { name: "Profit & Loss", exact: true }).first() }).last();
  const currency = report.getByRole("combobox", { name: "Profit & Loss currency" });
  await currency.waitFor();
  const summary = (title) => report.locator("section").filter({ has: page.locator("p").filter({ hasText: new RegExp("^" + title + "$") }) }).first();
  assert.ok((await summary("Revenue").innerText()).includes("LKR 6,500.00"));
  await currency.selectOption("USD");
  assert.ok((await summary("Revenue").innerText()).includes("USD 90.00"));
  assert.ok((await summary("Expenses").innerText()).includes("USD 25.00"));
  assert.ok((await summary("Profit").innerText()).includes("USD 65.00"));
  assert.ok((await summary("Net Profit Target").innerText()).includes("USD 90.00"));
  await report.locator(".recharts-surface").getByText("USD 0.00", { exact: true }).waitFor();
  await report.getByRole("button", { name: "Bar", exact: true }).click();
  await report.locator(".recharts-surface").getByText("USD 0.00", { exact: true }).waitFor();
  await report.getByRole("button", { name: "Table", exact: true }).click();
  const total = report.getByRole("row").filter({ has: page.getByRole("cell", { name: "Total", exact: true }) });
  assert.deepEqual((await total.locator("td").allTextContents()).slice(0, 5), ["Total", "USD 90.00", "USD 25.00", "USD 65.00", "USD 90.00"]);
  async function csv() {
    const [file] = await Promise.all([page.waitForEvent("download"), report.getByRole("button", { name: "Export", exact: true }).click()]);
    const [headers, ...rows] = fs.readFileSync(await file.path(), "utf8").split("\n").map((line) => JSON.parse("[" + line + "]"));
    return rows.map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index]])));
  }
  const exported = await csv();
  assert.ok(exported.every((row) => row.Currency === "USD"));
  assert.equal(exported.find((row) => row.Period === "Total").Profit, "65.00");
  await report.getByRole("button", { name: "Set Target", exact: true }).click();
  const dialog = page.getByRole("dialog"), amount = dialog.getByRole("spinbutton", { name: "Net profit target (USD)" });
  assert.equal(await amount.inputValue(), "90");
  await amount.fill("75.25");
  rejectTarget = true;
  await dialog.getByRole("button", { name: "Save Target" }).click();
  await dialog.getByRole("alert").filter({ hasText: "Target save failed" }).waitFor();
  assert.equal(await amount.inputValue(), "75.25");
  await dialog.getByRole("button", { name: "Save Target" }).click();
  await dialog.waitFor({ state: "detached" });
  assert.equal(writes.at(-1).currency, "USD");
  assert.equal(writes.at(-1).amount, 75.25);
  await currency.selectOption("LKR");
  await report.getByRole("button", { name: "Set Target", exact: true }).click();
  assert.equal(await dialog.getByRole("spinbutton", { name: "Net profit target (LKR)" }).inputValue(), "6000");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await currency.selectOption("USD");
  await report.getByRole("button", { name: "Set Target", exact: true }).click();
  assert.equal(await amount.inputValue(), "75.25");
  await dialog.getByRole("button", { name: "Remove target" }).click();
  await dialog.waitFor({ state: "detached" });
  assert.deepEqual(writes.at(-1), { method: "DELETE", pathname: "/api/financial-targets/" + month, currency: "USD" });
  await currency.selectOption("LKR");
  assert.ok((await summary("Net Profit Target").innerText()).includes("LKR 6,000.00"));
  assert.ok((await csv()).every((row) => row.Currency === "LKR"));
  await currency.selectOption("EUR");
  assert.ok((await summary("Revenue").innerText()).includes("EUR 0.00"));
  await page.setViewportSize({ width: 390, height: 844 });
  await currency.selectOption("USD");
  assert.ok((await summary("Revenue").innerText()).includes("USD 90.00"));
  assert.deepEqual(errors, []);
  await page.reload();
  await page.getByRole("tab", { name: "Summary", exact: true }).click();
  rejectLoad = true;
  await page.getByRole("button", { name: "Show existing Profit & Loss report" }).click();
  await report.getByRole("alert").filter({ hasText: "Targets unavailable" }).waitFor();
  assert.equal(await currency.count(), 0, "failed loads must not display zero financial results");
  await report.getByRole("button", { name: "Retry", exact: true }).click();
  await currency.waitFor();
});
