const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), Module = require("node:module");
const ts = require("typescript"), React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const root = path.resolve(__dirname, "..");
const cache = new Map();
function load(relative) {
  if (relative === "app/components/property-access-gate") return { usePropertyAccess: () => ({ role: "owner" }) };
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
const { reservationRoomOptions, roomCheckInError } = load("app/components/modules/front-desk/room-readiness.ts");
const { RoomReadinessNotice } = load("app/components/modules/front-desk/components/room-readiness-notice.tsx");
const utils = load("app/components/modules/front-desk/utils.ts");
const roomType = { id: "standard", name: "Standard", active: true, rooms: ["T101", "T102", "T103", "T104"], maxAdults: 2, maxChildren: 1, baseRate: 6500 };
const rooms = ["Dirty", "Dirty", "Clean", "WIP"].map((housekeeping, index) => ({ id: `room-${index}`, code: `T10${index + 1}`,
  roomTypeId: roomType.id, type: roomType.name, floor: "1", status: "Available", housekeeping, attendant: "" }));
const form = utils.bookingToForm(null, "2026-12-02", "hotel", [], "LKR", [roomType]);
form.roomLines[0] = { ...form.roomLines[0], roomTypeId: roomType.id, roomType: roomType.name, roomNumber: "", roomId: "" };
const options = (changes = {}, booking = null, reservations = [], roomList = rooms) => {
  const next = { ...form, ...changes };
  return reservationRoomOptions({ line: next.roomLines[0], form: next, booking, roomList, reservations });
};

test("room choices show dirty and cleaning status before selection without blocking reservations", () => {
  const result = options();
  assert.equal(result[0].unavailableReason, "");
  assert.match(result[0].label, /T101.*Dirty.*cleaning required before check-in/);
  assert.doesNotMatch(result[0].label, /Available/);
  assert.match(result[1].label, /T102.*Dirty/);
  assert.match(result[2].label, /Available.*Clean/);
  assert.match(result[3].label, /Cleaning in progress/);
  assert.equal(result[3].unavailableReason, "");
});

test("future reservations and day rooms show current housekeeping without treating it as a date block", () => {
  for (const changes of [{ checkIn: "2027-01-01", checkOut: "2027-01-03" }, { isDayRoom: true, checkOut: form.checkIn }]) {
    assert.equal(options(changes)[0].unavailableReason, "");
    assert.match(options(changes)[0].label, /Dirty/);
  }
});

test("an existing assignment retains its dirty warning and cannot bypass early check-in validation", () => {
  const line = { ...form.roomLines[0], roomNumber: "T102", roomId: rooms[1].id };
  const booking = { id: "saved", status: "Confirmed", room: "T102", reservationRooms: [line] };
  const result = options({ roomLines: [line] }, booking);
  assert.match(result[1].label, /Current assignment.*Dirty/);
  assert.equal(result[1].unavailableReason, "");
  assert.match(roomCheckInError(rooms[1], booking), /must be clean/);
  for (const checkIn of [{ checkInNow: true }, { status: "Checked-in" }]) {
    assert.equal(options({ roomLines: [line], ...checkIn }, booking)[1].unavailableReason, "Not ready for check-in");
  }
});

test("newly selected dirty rooms are disabled for immediate check-in; clean rooms remain usable", () => {
  const line = { ...form.roomLines[0], roomNumber: "T101" };
  const result = options({ checkInNow: true, roomLines: [line] });
  assert.equal(result[0].unavailableReason, "Not ready for check-in");
  assert.equal(result[2].unavailableReason, "");
  assert.equal(result[3].unavailableReason, "Not ready for check-in");
  assert.equal(roomCheckInError(rooms[2], null), "");
});

test("editing the current in-house guest keeps their occupied room, but another reservation cannot check in", () => {
  const occupied = { ...rooms[0], status: "Occupied", housekeeping: "Occupied" };
  const line = { ...form.roomLines[0], roomNumber: occupied.code };
  const booking = { status: "Checked-in", reservationRooms: [line] };
  assert.equal(roomCheckInError(occupied, booking), "");
  assert.match(roomCheckInError(occupied, null), /occupied.*cannot be checked in/);
});

test("date overlaps, duplicate choices and unavailable rooms keep their existing restrictions", () => {
  const overlapping = { id: "other", status: "Confirmed", room: "T101", roomType: "Standard", checkIn: form.checkIn, checkOut: form.checkOut };
  assert.equal(options({}, null, [overlapping])[0].unavailableReason, "reserved for these dates");
  const otherLine = { ...form.roomLines[0], id: "other-line", roomNumber: "T101" };
  assert.equal(options({ roomLines: [form.roomLines[0], otherLine] })[0].unavailableReason, "already selected");
  for (const status of ["Maintenance", "Out of Order"]) {
    assert.equal(options({}, null, [], [{ ...rooms[0], status }])[0].unavailableReason, status);
  }
});

test("unselected room warnings are visible without opening the dropdown", () => {
  const html = renderToStaticMarkup(React.createElement(RoomReadinessNotice, { rooms }));
  assert.match(html, /Housekeeping status now/);
  assert.match(html, /T101: Dirty/);
  assert.match(html, /T102: Dirty/);
  assert.match(html, /T104: Cleaning in progress/);
  assert.match(html, /Reservations can be saved/);
  assert.match(html, /Check-in stays blocked/);
  assert.equal(renderToStaticMarkup(React.createElement(RoomReadinessNotice, { rooms: [rooms[2]] })), "");
});

test("reservation editor displays the warning and includes readiness in a saved room's selected option", () => {
  const { ReservationEditor } = load("app/components/modules/front-desk/components/reservation-editor.tsx");
  const assigned = { ...form, guest: "Guest", roomLines: [{ ...form.roomLines[0], roomNumber: "T102", roomId: rooms[1].id }] };
  const html = renderToStaticMarkup(React.createElement(ReservationEditor, {
    propertyId: "hotel", booking: null, initialForm: assigned, reservations: [], roomList: rooms, onRoomsChanged() {},
    roomTypes: [roomType], businessBlocks: [], ratePlans: [], setRatePlans() {}, homeCurrency: "LKR", defaultDate: form.checkIn,
    onClose() {}, onSave: async () => ({ ok: false, error: "not submitted" }), onDelete: async () => {}, setToast() {}
  }));
  assert.match(html, /aria-label="Room housekeeping readiness"/);
  assert.doesNotMatch(html, /aria-label="Room T102 housekeeping status"/);
  assert.match(html, /T102.*Selected.*Dirty.*cleaning required before check-in/);
});
