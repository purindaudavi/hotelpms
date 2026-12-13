const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

async function buildFixture(outputPath) {
  const webpack = require("next/dist/compiled/webpack/webpack");
  webpack.init();
  const root = path.resolve(__dirname, "../..");
  const compiler = webpack.webpack({
    mode: "development", context: root, devtool: false,
    entry: path.join(__dirname, "receivables.tsx"),
    output: { path: outputPath, filename: "bundle.js" },
    resolve: { extensions: [".tsx", ".ts", ".js"], alias: { "@": root, "lucide-react": require.resolve("lucide-react") } },
    module: { rules: [{
      test: /\.tsx?$/, exclude: /node_modules/,
      loader: path.join(__dirname, "source-inspector-transpile.cjs"),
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

const browserOptions = {
  skip: !(process.env.PLAYWRIGHT_MODULE && process.env.BROWSER_EXECUTABLE)
    && "Set PLAYWRIGHT_MODULE and BROWSER_EXECUTABLE to run browser tests.",
  timeout: 60_000
};

async function financialsPage(t) {
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "pms-receivables-test-"));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(output)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(output).startsWith("pms-receivables-test-"));
    fs.rmSync(output, { recursive: true, force: true });
  });
  await buildFixture(output);
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
  const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.route("**/*", (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    if (request.isNavigationRequest()) {
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: '<div id="root"></div><script src="/bundle.js"></script>' });
    }
    if (pathname === "/bundle.js") return route.fulfill({ contentType: "application/javascript; charset=utf-8", path: path.join(output, "bundle.js") });
    return route.abort();
  });
  return page;
}

module.exports = { browserOptions, financialsPage };
