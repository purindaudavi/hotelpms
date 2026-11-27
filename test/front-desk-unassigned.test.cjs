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
  loaded.filename = filename;
  loaded.paths = module.paths;
  loaded.require = (name) => {
    if (name.startsWith("@/")) return load(name.slice(2));
    if (name.startsWith(".")) return load(path.relative(root, path.resolve(path.dirname(filename), name)));
    return require(name);
  };
  cache.set(filename, loaded);
  loaded._compile(compiled.outputText, filename);
  return loaded.exports;
}

const utils = load("app/components/modules/front-desk/utils.ts");
const { FrontDeskGrid } = load("app/components/modules/front-desk/components/front-desk-grid.tsx");
const rooms = ["T101", "T102", "T103"].map((code) => ({ id: code, code, type: "Standard", status: "Available" }));
const booking = {
  id: "website", resNo: "RES-WEB-TEST", guest: "Website Guest", status: "Confirmed", source: "Website",
  bookingSource: "Website", checkIn: "2026-11-27", checkOut: "2026-11-28", rooms: 1, room: "-",
  roomType: "Standard", reservationRooms: [{ id: "line", roomNumber: "", roomType: "Standard" }]
};
function render(reservations) {
  return renderToStaticMarkup(React.createElement(FrontDeskGrid, {
    columns: [{ key: "2026-11-27", date: "2026-11-27", label: "Fri", subLabel: "Nov 27" }],
    displayedDateRange: "27 Nov 2026", roomList: rooms, reservations, inventoryReservations: reservations,
    businessBlocks: [], tab: "Front Desk", dayUse: false, gridDays: 1, gridStartDate: "2026-11-27"
  }));
}

test("website bookings appear in an assignment row and count towards grid occupancy", () => {
  assert.equal(utils.occupiedOnDate(rooms, [booking], "2026-11-27", false), 1);
  const html = render([booking]);
  assert.match(html, /Needs room assignment/);
  assert.match(html, /Website Guest/);
  assert.match(html, /33%/);
  assert.equal(utils.occupiedOnDate(rooms, [booking], "2026-11-28", false), 0);
});

test("assigning a physical room moves the booking out of the unassigned row without changing the total", () => {
  const assigned = { ...booking, reservationRooms: [{ ...booking.reservationRooms[0], roomId: "T102", roomNumber: "T102" }] };
  assert.equal(utils.occupiedOnDate(rooms, [assigned], "2026-11-27", false), 1);
  const html = render([assigned]);
  assert.doesNotMatch(html, /Needs room assignment/);
  assert.match(html, /Website Guest/);
});

test("mixed room assignments and other room types are counted correctly", () => {
  const mixed = { ...booking, rooms: 3, reservationRooms: [
    { roomNumber: "T101", roomType: "Standard" },
    { roomNumber: "", roomType: "Standard" },
    { roomNumber: "", roomType: "Suite" }
  ] };
  assert.equal(utils.unassignedRoomCount(mixed, "Standard"), 1);
  assert.equal(utils.occupiedOnDate(rooms, [mixed], "2026-11-27", false), 2);
});

test("cancelled bookings appear as unassigned history without a room-assignment prompt", () => {
  const html = render([{ ...booking, status: "Cancelled" }]);
  assert.match(html, /Unassigned history/);
  assert.match(html, /Website Guest/);
  assert.doesNotMatch(html, /Needs room assignment|rooms to assign/);
});

test("legacy unassigned bookings remain visible", () => {
  const legacy = { ...booking, reservationRooms: undefined };
  assert.match(render([legacy]), /Needs room assignment/);
  assert.equal(utils.occupiedOnDate(rooms, [legacy], "2026-11-27", false), 1);
});


test("all saved reservation statuses retain their configured colour classes in the grid", () => {
  for (const [status, suffix] of Object.entries({
    Confirmed: "confirmed", Tentative: "tentative", "Checked-in": "checked-in",
    "Checked-out": "checked-out", Cancelled: "cancelled", "No Show": "no-show", Blocked: "blocked"
  })) {
    const assigned = { ...booking, status, reservationRooms: [{ ...booking.reservationRooms[0], roomNumber: "T101" }] };
    const html = render([assigned]);
    assert.match(html, /Website Guest/, status);
    assert.ok(html.includes('reservation-status-' + suffix + ' reservation-status-pill'), status);
    assert.ok(html.includes('aria-label="Website Guest, ' + status + ', RES-WEB-TEST"'), status);
  }
});

test("historical reservations display on their stay dates without blocking rooms or changing totals", () => {
  const { roomTypeAvailability } = load("app/lib/business-block-repository.ts");
  for (const status of ["Checked-out", "Cancelled", "No Show"]) {
    const history = { ...booking, id: status, status, reservationRooms: [{ ...booking.reservationRooms[0], roomNumber: "T101" }] };
    assert.equal(utils.bookingMatchesCell(history, "2026-11-27", "Front Desk", false), true, status);
    assert.equal(utils.bookingMatchesCell(history, "2026-11-26", "Front Desk", false), false);
    assert.equal(utils.bookingMatchesCell(history, "2026-11-28", "Front Desk", false), false);
    assert.equal(utils.bookingMatchesCell(history, "2026-11-27", "In House", false), false);
    assert.equal(utils.occupiedOnDate(rooms, [history], "2026-11-27", false), 0);
    assert.equal(utils.roomHasOverlap([history], "T101", "2026-11-27", "2026-11-28"), false);
    assert.equal(roomTypeAvailability("Standard", "2026-11-27", 3, [history], []), 3);
    assert.equal(roomTypeAvailability("Standard", "2026-11-27", 3, [history, booking], []), 2);
    assert.equal(utils.occupiedOnDate(rooms, [{ ...history, reservationRooms: booking.reservationRooms }], "2026-11-27", false), 0);
  }
});

test("active and historical bookings sharing a cell remain visible beyond the former two-booking limit", () => {
  const overlapping = ["Cancelled", "No Show", "Checked-out", "Confirmed"].map((status, index) => ({
    ...booking, id: String(index), guest: 'Guest ' + status, status,
    reservationRooms: [{ ...booking.reservationRooms[0], roomNumber: "T101" }]
  }));
  const html = render(overlapping);
  for (const status of ["Cancelled", "No Show", "Checked-out", "Confirmed"]) assert.ok(html.includes('Guest ' + status));
  assert.ok(html.indexOf('aria-label="Guest Confirmed') < html.indexOf('aria-label="Guest Cancelled'));
  assert.equal(utils.occupiedOnDate(rooms, overlapping, "2026-11-27", false), 1);
});

test("unassigned active work and history have separate rows", () => {
  const html = render([booking, { ...booking, id: "old", guest: "No-show Guest", status: "No Show" }]);
  assert.match(html, /Needs room assignment/);
  assert.match(html, /Unassigned history/);
  assert.match(html, /No-show Guest/);
  assert.equal(utils.occupiedOnDate(rooms, [booking, { ...booking, id: "old", status: "No Show" }], "2026-11-27", false), 1);
});

test("completed day rooms and moved-room history keep their original date and room placement", () => {
  const dayRoom = { ...booking, checkOut: booking.checkIn, isDayRoom: true, status: "Checked-out" };
  assert.equal(utils.bookingMatchesCell(dayRoom, "2026-11-27", "Front Desk", true), true);
  assert.equal(utils.bookingMatchesCell(dayRoom, "2026-11-28", "Front Desk", true), false);
  const moved = { ...booking, status: "Checked-out", checkOut: "2026-11-30",
    reservationRooms: [{ ...booking.reservationRooms[0], roomNumber: "T102", currentAssignmentFrom: "2026-11-28" }],
    roomMoves: [{ fromRoomNumber: "T101", previousAssignedFrom: "2026-11-27", businessDate: "2026-11-28" }]
  };
  assert.deepEqual(utils.reservationRoomNumbers(moved, "2026-11-27"), ["T101"]);
  assert.deepEqual(utils.reservationRoomNumbers(moved, "2026-11-28"), ["T102"]);
  assert.deepEqual(utils.reservationRoomNumbers(moved, "2026-11-30"), []);
});
