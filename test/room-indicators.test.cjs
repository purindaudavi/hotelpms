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
const theme = load("app/lib/property-theme.ts");
const { roomIndicatorStatus } = load("app/lib/room-status.ts");
const { FrontDeskGrid } = load("app/components/modules/front-desk/components/front-desk-grid.tsx");
const { ThemeTab } = load("app/components/modules/settings/property/theme-colors.tsx");

test("room indicator uses housekeeping and operational precedence independently of booking dates", () => {
  for (const [status, housekeeping, expected] of [
    ["Available", "Dirty", "dirty"], ["Available", "WIP", "in_progress"],
    ["Available", "Clean", "available"], ["Occupied", "Dirty", "occupied"],
    ["Occupied", "WIP", "occupied"], ["Available", "Occupied", "occupied"],
    ["Maintenance", "Clean", "maintenance"], ["Out of Order", "Dirty", "out_of_order"]
  ]) assert.equal(roomIndicatorStatus({ status, housekeeping }), expected);
});

test("old cached themes receive defaults, custom colors survive and invalid colors fall back", () => {
  const old = theme.normalizePropertyTheme({ accent: "#123456", statusColors: { Tentative: "#654321" } });
  assert.deepEqual(old.roomStatusColors, theme.DEFAULT_PROPERTY_THEME.roomStatusColors);
  assert.equal(old.statusColors.Tentative, "#654321");
  const custom = theme.normalizePropertyTheme({ roomStatusColors: { dirty: "#aabbcc", occupied: "red", available: "#123" } });
  assert.equal(custom.roomStatusColors.dirty, "#aabbcc");
  assert.equal(custom.roomStatusColors.occupied, "#facc15");
  assert.equal(custom.roomStatusColors.available, "#22c55e");
});

test("property CSS colors are replaced when switching between customized and legacy properties", () => {
  const styles = new Map();
  const previousDocument = global.document;
  global.document = { documentElement: { style: { setProperty: (key, value) => styles.set(key, value) } } };
  try {
    theme.applyPropertyTheme(theme.normalizePropertyTheme({ roomStatusColors: { dirty: "#aabbcc" } }));
    assert.equal(styles.get("--room-status-dirty"), "#aabbcc");
    theme.applyPropertyTheme(theme.normalizePropertyTheme({}));
    assert.equal(styles.get("--room-status-dirty"), "#ef4444");
    assert.equal(styles.get("--reservation-confirmed"), "#10b981");
  } finally { global.document = previousDocument; }
});

test("grid labels dirty T101/T102 and clean T103 with distinct configurable dots and accessible status", () => {
  const rooms = ["T101", "T102", "T103"].map((code, index) => ({ id: code, code, type: "Standard",
    status: "Available", housekeeping: index < 2 ? "Dirty" : "Clean" }));
  const html = renderToStaticMarkup(React.createElement(FrontDeskGrid, {
    columns: [{ key: "2026-11-27", date: "2026-11-27", label: "Fri", subLabel: "Nov 27" }],
    displayedDateRange: "27 Nov 2026", roomList: rooms, reservations: [], inventoryReservations: [],
    businessBlocks: [], tab: "Front Desk", dayUse: false, gridDays: 1, gridStartDate: "2026-11-27"
  }));
  assert.match(html, /aria-label="T101: Dirty"/);
  assert.match(html, /aria-label="T102: Dirty"/);
  assert.match(html, /aria-label="T103: Clean \/ Available"/);
  assert.match(html, /background-color:var\(--room-status-dirty, #ef4444\)/);
  assert.match(html, /background-color:var\(--room-status-available, #22c55e\)/);
  assert.match(html, /Current room status/);
  assert.match(html, /Reservation status colors/);
});

test("property theme offers all room indicator colors and rejects an invalid draft", () => {
  const render = value => renderToStaticMarkup(React.createElement(ThemeTab, {
    value, defaults: theme.DEFAULT_PROPERTY_THEME, setValue() {}, onSave: async () => {}
  }));
  const html = render(theme.DEFAULT_PROPERTY_THEME);
  assert.match(html, /Front Desk Room Status Colors/);
  for (const { label } of theme.roomStatusOptions) assert.ok(html.includes(`${label} room indicator hex color`));
  const invalid = render({ ...theme.DEFAULT_PROPERTY_THEME, roomStatusColors: { ...theme.DEFAULT_PROPERTY_THEME.roomStatusColors, dirty: "bad" } });
  assert.match(invalid, /aria-invalid="true"/);
  assert.match(invalid, /<button[^>]*disabled=""[^>]*>Save Theme Colors<\/button>/);
});
