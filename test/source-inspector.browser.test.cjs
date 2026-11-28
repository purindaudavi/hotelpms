const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const os = require("node:os");
const test = require("node:test");
const { createRequire } = require("node:module");

const root = path.resolve(__dirname, "..");
const projectRequire = createRequire(path.join(root, "package.json"));
const fixturePath = path.join(__dirname, "fixtures/source-inspector.tsx");
const fixture = fs.readFileSync(fixturePath, "utf8");
const expectedLocation = (needle, offset = 0) => {
  const position = fixture.indexOf(needle, offset);
  assert.notEqual(position, -1, needle);
  const previous = fixture.slice(0, position);
  return { file: fixturePath.replaceAll("\\", "/"), line: String(previous.split("\n").length), column: String(position - previous.lastIndexOf("\n")) };
};

function bundle(webpack, outputPath) {
  return new Promise((resolve, reject) => {
    const compiler = webpack.webpack({
      mode: "development", context: root, entry: fixturePath, devtool: false,
      output: { path: outputPath, filename: "bundle.js" },
      resolve: { extensions: [".tsx", ".ts", ".js"], alias: { "@": root }, modules: [path.join(root, "node_modules")] },
      module: { rules: [
        { test: /\.[jt]sx?$/, exclude: /node_modules/, use: [{ loader: path.join(__dirname, "fixtures/source-inspector-transpile.cjs"), options: { typescript: projectRequire.resolve("typescript") } }] },
        { include: [fixturePath, path.join(root, "app/components/modules/dashboard/components/dashboard-controls.tsx")], enforce: "pre", use: [path.join(root, "scripts/source-inspector-loader.cjs")] },
      ] },
      plugins: [new webpack.webpack.DefinePlugin({ "process.env.NODE_ENV": JSON.stringify("development"), "process.env.NEXT_PUBLIC_SOURCE_INSPECTOR": JSON.stringify("1") })],
      stats: "errors-warnings",
    });
    compiler.run((error, stats) => compiler.close(() => {
      if (error) return reject(error);
      if (stats.hasErrors()) return reject(new Error(stats.toString("errors-warnings")));
      resolve();
    }));
  });
}

async function main(t, outputPath) {
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
  const webpack = projectRequire("next/dist/compiled/webpack/webpack");
  webpack.init();
  await bundle(webpack, outputPath);
  const bundleText = fs.readFileSync(path.join(outputPath, "bundle.js"));
  const server = http.createServer((request, response) => {
    if (request.url === "/bundle.js") { response.setHeader("Content-Type", "application/javascript"); return response.end(bundleText); }
    response.setHeader("Content-Type", "text/html");
    response.end('<!doctype html><html><head><style>body{font:18px Arial;margin:30px}p{min-height:28px}</style></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE, headless: true });
    const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
    const requests = [];
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("http://localhost:5678/**", async (route) => {
      requests.push(Object.fromEntries(new URL(route.request().url()).searchParams));
      await route.fulfill({ status: 200, contentType: "text/plain", body: "ok", headers: { "Access-Control-Allow-Origin": "*" } });
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.getByRole("button", { name: "Enable source inspector" }).waitFor();
    await page.keyboard.press("Control+Alt+/");
    await page.getByRole("button", { name: "Disable source inspector" }).waitFor();

    async function textPoint(testId, contains) {
      return page.getByTestId(testId).evaluate((element, contains) => {
        if (element.querySelector("dt")) element = element.querySelector("dt");
        const node = [...element.childNodes].find((child) => child.nodeType === Node.TEXT_NODE && child.textContent.includes(contains));
        if (!node) throw new Error("No matching direct text node: " + contains);
        const range = document.createRange();
        const start = node.textContent.indexOf(contains);
        range.setStart(node, start);
        range.setEnd(node, start + contains.length);
        const rect = range.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      }, contains);
    }
    let passed = 0;
    async function checkPoint(point, expected, label) {
      await page.mouse.move(point.x, point.y);
      const visibleStatus = page.locator('[role="status"]:visible').first();
      await visibleStatus.waitFor();
      const tooltip = await visibleStatus.textContent();
      assert.ok(tooltip.includes(`:${expected.line}:${expected.column}`), `${label}: tooltip ${tooltip}`);
      const before = requests.length;
      const opened = page.waitForResponse((response) => response.url().startsWith("http://localhost:5678/?"));
      await page.mouse.click(point.x, point.y);
      await opened;
      assert.equal(requests.length, before + 1, `${label}: editor request count`);
      assert.deepEqual(requests.at(-1), expected, label);
      passed += 1;
    }
    async function checkText(testId, text, expected, label = testId) {
      await checkPoint(await textPoint(testId, text), expected, label);
    }

    const firstTitle = fixture.indexOf('title="Checkouts today"');
    await checkText("first", "Checkouts today", expectedLocation('"Checkouts today"', firstTitle));
    await checkText("second", "Checkouts today", expectedLocation('"Checkouts today"', fixture.indexOf('title="Checkouts today"', firstTitle + 1)), "same text, second callsite");
    await checkText("member", "Member title", expectedLocation('"Member title"'));
    await checkText("creator", "Original creator", expectedLocation('"Original creator"'), "JSX creator through wrapper");
    await checkText("mixed", "Bound label", expectedLocation('"Bound label"'));
    await checkText("mixed", "Prefix", expectedLocation("Prefix "), "mixed prefix literal");
    await checkText("direct", "Direct literal", expectedLocation("Direct literal"));
    await checkText("actual", "Actual checkouts today", expectedLocation('"Actual checkouts today"'), "real DashboardMetricCard title literal");

    const changing = fixture.indexOf("{phase ?");
    const firstSame = fixture.indexOf('"Same title"', changing);
    const secondSame = fixture.indexOf('"Same title"', firstSame + 1);
    await checkText("changing", "Same title", expectedLocation('"Same title"', secondSame), "initial conditional callsite");
    await page.evaluate(() => { window.savedChangingNode = document.querySelector('[data-testid="changing"]'); window.changeFixturePhase(); });
    await page.locator('[data-testid="fixture"][data-phase="1"]').waitFor();
    assert.equal(await page.evaluate(() => window.savedChangingNode === document.querySelector('[data-testid="changing"]')), true, "host node reused across render");
    await checkText("changing", "Same title", expectedLocation('"Same title"', firstSame), "updated conditional callsite");
    await page.evaluate(() => window.changeFixturePhase());
    await page.locator('[data-testid="fixture"][data-phase="0"]').waitFor();
    await checkText("changing", "Same title", expectedLocation('"Same title"', secondSame), "second update alternate");

    const rect = await page.getByTestId("first").boundingBox();
    await checkPoint({ x: rect.x + 250, y: rect.y + rect.height / 2 }, expectedLocation("<dt "), "empty label area uses JSX element");
    const icon = await page.getByTestId("first-icon").boundingBox();
    await checkPoint({ x: icon.x + 25, y: icon.y + 6 }, expectedLocation('<svg width="32"'), "nested SVG keeps its own JSX location");
    assert.deepEqual(errors, [], "browser runtime errors");
    t.diagnostic(`${passed} real React hover/click cases passed with exact editor coordinates and no browser errors.`);
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

test("source inspector resolves text and element locations in React across updates", {
  skip: !(process.env.PLAYWRIGHT_MODULE && process.env.BROWSER_EXECUTABLE)
    && "Set PLAYWRIGHT_MODULE to an installed Playwright module and BROWSER_EXECUTABLE to Chromium to run this browser regression.",
  timeout: 60_000,
}, async (t) => {
  const outputPath = fs.mkdtempSync(path.join(os.tmpdir(), "pms-source-inspector-test-"));
  try {
    await main(t, outputPath);
  } finally {
    assert.equal(path.dirname(path.resolve(outputPath)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(outputPath).startsWith("pms-source-inspector-test-"));
    fs.rmSync(outputPath, { recursive: true, force: true });
  }
});
