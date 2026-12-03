const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const root = path.resolve(__dirname, "..");
const cache = new Map();
function load(relative) {
  let filename = path.resolve(root, relative);
  if (!path.extname(filename)) filename += fs.existsSync(filename + ".ts") ? ".ts" : ".tsx";
  if (cache.has(filename)) return cache.get(filename).exports;
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }
  });
  const loaded = new Module(filename, module);
  loaded.filename = filename; loaded.paths = module.paths;
  loaded.require = name => name.startsWith("@/") ? load(name.slice(2)) : name.startsWith(".")
    ? load(path.relative(root, path.resolve(path.dirname(filename), name))) : require(name);
  cache.set(filename, loaded); loaded._compile(compiled.outputText, filename); return loaded.exports;
}

const { FrontDeskOverviewCards } = load("app/components/modules/front-desk/components/front-desk-overview-cards.tsx");
const summary = { arrivals: { total: 5, completed: 1, guests: 10 }, checkouts: { total: 4, completed: 2, deadline: "12:00", unpaid_bills: 1 },
  in_house: { rooms: 5, total: 11, guests: 12 }, rooms_ready: { ready: 1, total: 4, dirty: 2, out_of_order: 1, cleaning: 0, maintenance: 0 } };
const render = overview => renderToStaticMarkup(React.createElement(FrontDeskOverviewCards, { overview }));

test("Front Desk cards use room progress and operational details without owner revenue or occupancy cards", () => {
  const html = render(summary);
  for (const title of ["Arrivals", "Checkouts today", "In-house", "Rooms ready"]) assert.ok(html.includes(title));
  assert.match(html, /of 5 checked in/); assert.match(html, /of 4 checked out/);
  assert.match(html, /By 12:00 · 1 unpaid bill/); assert.match(html, /12 guests/);
  assert.match(html, /of 11 rooms occupied/); assert.match(html, /of 4 rooms ready for arrival/);
  assert.doesNotMatch(html, /Revenue|Occupancy|LKR/);
});

test("readiness counts identify real statuses accessibly and use the property room theme colors", () => {
  const html = render(summary);
  assert.match(html, /2 rooms dirty, 1 room out of order/);
  assert.match(html, /var\(--room-status-dirty, #ef4444\)/);
  assert.match(html, /var\(--room-status-out-of-order, #64748b\)/);
});

test("loading and empty states do not show example counts or invalid progress widths", () => {
  const loading = render(null); assert.match(loading, /aria-busy="true"/); assert.match(loading, /Loading arrivals/);
  const empty = render({ arrivals: { total: 0, completed: 0, guests: 0 }, checkouts: { total: 0, completed: 0, deadline: null, unpaid_bills: 0 },
    in_house: { rooms: 0, total: 0, guests: 0 }, rooms_ready: { ready: 0, total: 0, dirty: 0, out_of_order: 0, cleaning: 0, maintenance: 0 } });
  assert.match(empty, /Checkout time not set/); assert.match(empty, /0 unpaid bills/);
  assert.doesNotMatch(empty, /NaN|Infinity|12:00/);
});
