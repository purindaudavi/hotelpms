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
    entry: path.join(__dirname, "fixtures/email-template-preview.tsx"),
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

test("default and custom-template previews use the selected hotel's identity", {
  skip: !(process.env.PLAYWRIGHT_MODULE && process.env.BROWSER_EXECUTABLE)
    && "Set PLAYWRIGHT_MODULE and BROWSER_EXECUTABLE to run browser tests.",
  timeout: 60_000
}, async (t) => {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "pms-email-preview-test-"));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(output)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(output).startsWith("pms-email-preview-test-"));
    fs.rmSync(output, { recursive: true, force: true });
  });
  await buildFixture(output);
  const browser = await require(process.env.PLAYWRIGHT_MODULE).chromium.launch({
    executablePath: process.env.BROWSER_EXECUTABLE, headless: true
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const request = route.request(), url = new URL(request.url());
    if (request.isNavigationRequest()) return route.fulfill({
      contentType: "text/html; charset=utf-8", body: '<div id="root"></div><script src="/bundle.js"></script>'
    });
    if (url.pathname === "/bundle.js") return route.fulfill({
      contentType: "application/javascript; charset=utf-8", path: path.join(output, "bundle.js")
    });
    if (url.pathname === "/api/email-templates" && request.method() === "GET") {
      const second = url.searchParams.get("property_id") === "hotel-b";
      return route.fulfill({ json: {
        settings: { useDefaultTemplates: true }, templates: [],
        previewVariables: {
          hotelName: second ? "Hill Inn" : "Palm Lodge", hotelPhone: second ? "+94772345678" : "+94771234567",
          hotelContact: second ? "+94772345678 / hill@example.test" : "+94771234567 / palm@example.test",
          currency: second ? "USD" : "LKR"
        },
        defaults: [{
          id: "default-confirmation", category: "confirmation", name: "Default", subject: "Booking Confirmation",
          active: false, updatedAt: null, builtIn: true,
          blocks: [
            { id: "header", kind: "header", title: "Booking Confirmation", content: "Welcome to {{hotelName}}" },
            { id: "reservation", kind: "reservation", title: "Your stay", content: "Total: {{currency}} {{totalAmount}}" },
            { id: "footer", kind: "footer", title: "Contact", content: "{{hotelContact}}" }
          ]
        }]
      } });
    }
    return route.abort();
  });
  await page.goto("http://pms.test/properties/hotel-a/settings/templates");
  await page.getByText("Welcome to Palm Lodge", { exact: true }).waitFor();
  await page.getByText("Total: LKR 52,000.00", { exact: true }).waitFor();
  await page.getByText("+94771234567 / palm@example.test", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Create Template", exact: true }).click();
  await page.getByRole("heading", { name: "Create email template", exact: true }).waitFor();
  await page.getByText("Welcome to Palm Lodge", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Hotel B", exact: true }).click();
  await page.getByText("Welcome to Hill Inn", { exact: true }).waitFor();
  await page.getByText("Total: USD 52,000.00", { exact: true }).waitFor();
  assert.equal(await page.getByRole("heading", { name: "Create email template", exact: true }).count(), 0);
  assert.doesNotMatch(await page.locator("body").innerText(), /Ronaka|Palm Lodge|94771234567|palm@example\.test/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Create Template", exact: true }).click();
  await page.getByText("Welcome to Hill Inn", { exact: true }).waitFor();
  await page.getByText("+94772345678 / hill@example.test", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
});
