const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function loadApi() {
  const calls = [];
  const response = { data: { reservation: {
    _id: "booking", reservation_no: "RES-TEST", status: "confirmed", check_in: "2026-12-20", check_out: "2026-12-21",
    rooms: [], occupants: [], booker: { name: "Test Guest" },
    financial_summary: { grand_total: 6500, paid_total: 2500 }
  } } };
  const filename = path.resolve(__dirname, "../app/lib/bookings-api.ts");
  const loaded = new Module(filename, module);
  loaded.require = (name) => {
    if (name === "./current-user") return { currentSessionUser: { email: "test@example.test", name: "Test Clerk" } };
    if (name === "./api") return { api: Object.fromEntries(["post", "patch"].map((method) => [
      method, async (url, body, options) => { calls.push({ method, url, body, options }); return response; }
    ])) };
    return module.require(name);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText, filename);
  return { ...loaded.exports, calls };
}

const booking = {
  id: "booking", guest: "Test Guest", status: "Confirmed", paid: 0, total: 6500,
  checkIn: "2026-12-20", checkOut: "2026-12-21", currency: "LKR",
  phone: "-", email: "-", country: "Sri Lanka", source: "Direct",
  reservationRooms: []
};

test("saving an old reservation form omits cached payment totals and uses the server's paid amount", async () => {
  const api = loadApi();
  const saved = await api.updateReservation("hotel", { ...booking, reservationRemarks: "Updated note" });
  assert.equal(api.calls.length, 1);
  assert.equal(api.calls[0].method, "patch");
  assert.equal(api.calls[0].options.params.property_id, "hotel");
  assert.deepEqual(api.calls[0].body.financial_summary, { room_total: 6500, grand_total: 6500 });
  assert.equal(api.calls[0].body.reservation_remarks, "Updated note");
  assert.equal(saved.paid, 2500);
  assert.equal(booking.paid, 0);
});

test("neither ordinary creation nor business-block pickup sends an unsupported paid balance", async () => {
  const api = loadApi();
  await api.createReservation("hotel", { ...booking, paid: 6500 });
  await api.createReservationFromBusinessBlock("hotel", "block", "allocation", { ...booking, paid: 6500 });
  assert.equal(api.calls.length, 2);
  for (const call of api.calls) {
    assert.equal(call.method, "post");
    assert.equal(call.body.property_id, "hotel");
    assert.ok(!Object.hasOwn(call.body.financial_summary, "paid_total"));
  }
});
