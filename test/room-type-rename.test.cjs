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
  loaded.require = name => name.startsWith("@/") ? load(name.slice(2))
    : name.startsWith(".") ? load(path.relative(root, path.resolve(path.dirname(filename), name))) : require(name);
  cache.set(filename, loaded); loaded._compile(compiled.outputText, filename); return loaded.exports;
}
const { sameRoomType } = load("app/lib/room-type-identity.ts");
const { roomTypeAvailability, validateBlockActivation } = load("app/lib/business-block-repository.ts");
const utils = load("app/components/modules/front-desk/utils.ts");
const { FrontDeskGrid } = load("app/components/modules/front-desk/components/front-desk-grid.tsx");
const roomType = { id: "type-1", name: "Garden Standard", active: true, rooms: ["101", "102", "103"], maxAdults: 2, maxChildren: 0, baseRate: 6500 };
const rooms = roomType.rooms.map(code => ({ id: code, code, type: roomType.name, roomTypeId: roomType.id, status: "Available" }));
const booking = { id: "booking", resNo: "RENAME-1", guest: "Rename Guest", status: "Confirmed", room: "-", rooms: 1,
  roomType: "Old Standard", checkIn: "2026-11-28", checkOut: "2026-11-30", total: 13000,
  reservationRooms: [{ id: "line-1", roomTypeId: roomType.id, roomType: "Old Standard", roomNumber: "", originalNightlyRate: 6500, effectiveNightlyRate: 6500 }] };
test("stable type IDs survive renames and prevent mixing a new type that reuses an old name", () => {
  assert.ok(sameRoomType("type-1", "Old Standard", "type-1", "Garden Standard"));
  assert.equal(sameRoomType("type-1", "Old Standard", "type-2", "Old Standard"), false);
  assert.ok(sameRoomType(undefined, "Legacy Standard", "type-1", "Legacy Standard"));
});
test("availability includes reservations and group holds saved before the rename", () => {
  const allocation = { id: "allocation", businessBlockId: "group", roomTypeId: roomType.id, roomTypeName: "Old Standard", quantity: 1, releasedQuantity: 0 };
  const block = { id: "group", status: "Active", checkIn: booking.checkIn, checkOut: booking.checkOut, allocations: [allocation] };
  assert.equal(roomTypeAvailability(roomType.name, booking.checkIn, 3, [booking], [block], undefined, roomType.id), 1);
  assert.equal(validateBlockActivation(block, [], [booking], { [roomType.id]: 3 }), "");
  assert.match(validateBlockActivation(block, [], [booking], { [roomType.id]: 1 }), /only 0/);
  const unrelated = { ...booking, reservationRooms: [{ ...booking.reservationRooms[0], roomTypeId: "another-type", roomType: roomType.name }] };
  assert.equal(roomTypeAvailability(roomType.name, booking.checkIn, 3, [unrelated], [], undefined, roomType.id), 3);
});
test("old-name unassigned bookings still appear in the renamed front-desk group and occupancy totals", () => {
  assert.equal(utils.unassignedRoomCount(booking, roomType.name, roomType.id), 1);
  assert.equal(utils.occupiedOnDate(rooms, [booking], booking.checkIn, false), 1);
  const html = renderToStaticMarkup(React.createElement(FrontDeskGrid, {
    columns: [{ key: booking.checkIn, date: booking.checkIn, label: "Sat", subLabel: "Nov 28" }],
    displayedDateRange: "28 Nov 2026", roomList: rooms, reservations: [booking], inventoryReservations: [booking],
    businessBlocks: [], tab: "Front Desk", dayUse: false, gridDays: 1, gridStartDate: booking.checkIn
  }));
  assert.match(html, /Garden Standard/); assert.match(html, /Rename Guest/); assert.match(html, /Needs room assignment/); assert.match(html, /2\/3/);
});
test("opening a pre-rename reservation uses the current catalog label without changing its financial data or saved snapshot", () => {
  const before = structuredClone(booking);
  const form = utils.bookingToForm(booking, booking.checkIn, "hotel", [], "LKR", [roomType]);
  assert.equal(form.roomLines[0].roomType, roomType.name);
  assert.equal(form.roomLines[0].roomTypeId, roomType.id);
  assert.equal(form.roomLines[0].effectiveNightlyRate, 6500);
  assert.equal(form.checkOut, booking.checkOut);
  assert.deepEqual(booking, before);
});
