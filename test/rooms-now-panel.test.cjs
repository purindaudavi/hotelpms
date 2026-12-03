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

const { RoomsNowPanel } = load("app/components/modules/front-desk/components/rooms-now-panel.tsx");
const { groupRoomsNow, createRoomsNowDemo } = load("app/components/modules/front-desk/rooms-now-data.ts");
const render = (rooms, propertyId = "test-property") => renderToStaticMarkup(React.createElement(RoomsNowPanel, { rooms, propertyId }));
const live = [
  { id: "101", code: "T101", status: "dirty" }, { id: "102", code: "T102", status: "dirty" },
  { id: "103", code: "T103", status: "available" }, { id: "104", code: "T104", status: "occupied" }
];

test("design F shows actionable rooms as links and keeps Clean and Occupied as counts", () => {
  const html = render(live);
  assert.match(html, /Room Status/); assert.match(html, /2 waiting/);
  assert.match(html, /for cleaning or repairs/); assert.match(html, /Rooms needing attention/);
  for (const label of ["Clean: 1", "Dirty: 2", "Cleaning: 0", "Occupied: 1", "Out of order: 0"]) assert.ok(html.includes(label));
  assert.equal((html.match(/<li>/g) || []).length, 2);
  assert.match(html, /Room T101: Dirty\. Open Housekeeping Board/);
  assert.match(html, /href="\/properties\/test-property\/housekeeping\/board\?room=T102"/);
  assert.match(html, /href="\/properties\/test-property\/housekeeping\/board"/);
  assert.doesNotMatch(html, /T103|T104|<h3[^>]*>Clean|No rooms waiting/);
  for (const variable of ["available", "dirty", "in-progress", "occupied", "out-of-order"]) assert.ok(html.includes(`var(--room-status-${variable}`));
  assert.doesNotMatch(html, /role="tooltip"|Show room status counts|color-mix/);
});

test("the demo checkbox defaults off and does not replace live room identities", () => {
  const html = render(live);
  assert.match(html, /type="checkbox"/); assert.match(html, /Demo data/);
  assert.doesNotMatch(html, /checked=""|demo-room-|Demo preview|Room 308:/);
  assert.match(html, /Room T101: Dirty/);
});

test("the 24-room reference sample is unique, correctly grouped and independent of live data", () => {
  const sample = createRoomsNowDemo();
  assert.equal(sample.length, 24); assert.equal(new Set(sample.map(room => room.code)).size, 24);
  assert.deepEqual(groupRoomsNow(sample).map(group => [group.label, group.rooms.length]), [
    ["Clean", 9], ["Dirty", 4], ["Cleaning", 2], ["Occupied", 7], ["Out of order", 1], ["Maintenance", 1]
  ]);
  assert.equal(sample.find(room => room.code === "304").status, "maintenance");
  const html = render(sample);
  assert.match(html, /8 waiting/);
  assert.equal((html.match(/<h3 /g) || []).length, 4);
  assert.equal((html.match(/<li>/g) || []).length, 8);
  assert.deepEqual([...html.matchAll(/<h3[^>]*>.*?<\/span>(.*?)<\/h3>/g)].map(match => match[1]), ["Dirty", "Cleaning", "Out of order", "Maintenance"]);
  sample[0].code = "changed";
  assert.equal(createRoomsNowDemo()[0].code, "104");
  assert.deepEqual(live.map(room => room.code), ["T101", "T102", "T103", "T104"]);
});

test("grouping sorts room codes numerically without mutating input and retains maintenance rooms", () => {
  const rooms = [{ id: "10", code: "T10", status: "dirty" }, { id: "2", code: "T2", status: "dirty" }, { id: "fix", code: "T11", status: "maintenance" }];
  const before = JSON.stringify(rooms), groups = groupRoomsNow(rooms);
  assert.deepEqual(groups.find(group => group.key === "dirty").rooms.map(room => room.code), ["T2", "T10"]);
  assert.equal(groups.at(-1).label, "Maintenance");
  assert.equal(JSON.stringify(rooms), before);
  assert.match(render(rooms), /var\(--room-status-maintenance/);
});

test("loading and empty live properties have distinct states without sample room codes", () => {
  const loading = render(null); assert.match(loading, /Loading room status/); assert.match(loading, /aria-busy="true"/);
  assert.doesNotMatch(loading, /Room T101|No rooms waiting|Room status summary/);
  const empty = render([]); assert.match(empty, /No active rooms to show/); assert.match(empty, /aria-busy="false"/);
  assert.match(empty, /0 rooms/); assert.doesNotMatch(empty, /No rooms waiting|Room status summary/);
});

test("all clear shows no room chips and retains zero action counts", () => {
  const html = render(live.map(room => ({ ...room, status: room.status === "dirty" ? "available" : room.status })));
  assert.match(html, /4 rooms/); assert.match(html, /No rooms waiting for cleaning or repairs/);
  for (const label of ["Clean: 3", "Occupied: 1", "Dirty: 0", "Cleaning: 0", "Out of order: 0"]) assert.ok(html.includes(label));
  assert.doesNotMatch(html, /Rooms needing attention|<li>|T101|T104/);
});

test("Housekeeping links encode property and room identifiers", () => {
  const html = render([{ id: "special", code: "A & B/2?", status: "dirty" }], "property /2");
  assert.match(html, /href="\/properties\/property%20%2F2\/housekeeping\/board\?room=A%20%26%20B%2F2%3F"/);
});

