const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const filename = path.resolve(__dirname, "../app/lib/checkout-alerts.ts");
const loaded = new Module(filename, module);
loaded._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText, filename);
const { getCheckoutAlerts } = loaded.exports;

const settings = { checkOutTimeFrom: "10:00", checkOutTimeTo: "12:00", timezone: "Asia/Colombo" };
const booking = { id: "guest", status: "Checked-in", checkOut: "2026-11-28" };
const alertsAt = (now, policy = settings, record = booking) => getCheckoutAlerts([record], policy, Date.parse(now));

test("warning starts exactly two hours before the property's noon deadline", () => {
  assert.deepEqual(alertsAt("2026-11-28T04:29:59Z"), {});
  const alert = alertsAt("2026-11-28T04:30:00Z").guest;
  assert.equal(alert.title, "Checkout due in 2 hours");
  assert.match(alert.deadline, /28 Nov 2026/);
  assert.match(alert.deadline, /12:00 pm/);
  assert.match(alert.deadline, /Asia\/Colombo/);
  assert.equal(alertsAt("2026-11-28T05:00:00Z").guest.title, "Checkout due in 1 hour 30 min");
  assert.equal(alertsAt("2026-11-28T06:29:59Z").guest.title, "Checkout due in 1 min");
});

test("overdue warning persists through the next day until checkout is recorded", () => {
  assert.equal(alertsAt("2026-11-28T06:30:00Z").guest.title, "Checkout overdue");
  assert.equal(alertsAt("2026-11-29T06:30:00Z").guest.title, "Checkout overdue");
  for (const status of ["Confirmed", "Tentative", "Checked-out", "Cancelled", "No Show", "Blocked"]) {
    assert.deepEqual(alertsAt("2026-11-29T06:30:00Z", settings, { ...booking, status }), {}, status);
  }
});

test("extending a checked-in stay clears its old warning", () => {
  assert.deepEqual(alertsAt("2026-11-29T04:00:00Z", settings, { ...booking, checkOut: "2026-11-30" }), {});
});

test("custom deadlines and property timezones determine the warning", () => {
  const custom = { ...settings, checkOutTimeFrom: "07:00", checkOutTimeTo: "08:45" };
  assert.deepEqual(alertsAt("2026-11-28T01:14:59Z", custom), {});
  assert.equal(alertsAt("2026-11-28T01:15:00Z", custom).guest.title, "Checkout due in 2 hours");
  const ny = { ...settings, timezone: "America/New_York" };
  assert.deepEqual(alertsAt("2026-11-28T14:59:59Z", ny), {});
  assert.equal(alertsAt("2026-11-28T15:00:00Z", ny).guest.title, "Checkout due in 2 hours");
});

test("daylight saving uses the property's actual offset on the checkout date", () => {
  const ny = { ...settings, timezone: "America/New_York" };
  const record = { ...booking, checkOut: "2026-03-08" };
  assert.deepEqual(alertsAt("2026-03-08T13:59:59Z", ny, record), {});
  assert.equal(alertsAt("2026-03-08T14:00:00Z", ny, record).guest.title, "Checkout due in 2 hours");
  assert.equal(alertsAt("2026-03-08T16:00:00Z", ny, record).guest.title, "Checkout overdue");
});

test("a window across midnight ends on the next date, including across month end", () => {
  const midnight = { ...settings, checkOutTimeFrom: "23:00", checkOutTimeTo: "01:00" };
  const record = { ...booking, checkOut: "2026-11-30" };
  assert.deepEqual(alertsAt("2026-11-30T17:29:59Z", midnight, record), {});
  assert.equal(alertsAt("2026-11-30T17:30:00Z", midnight, record).guest.title, "Checkout due in 2 hours");
  const overdue = alertsAt("2026-11-30T19:30:00Z", midnight, record).guest;
  assert.equal(overdue.title, "Checkout overdue");
  assert.match(overdue.deadline, /1 Dec 2026/);
});

test("multiple bookings and invalid dates or settings do not leak incorrect warnings", () => {
  const records = [booking, { ...booking, id: "second" }, { ...booking, id: "future", checkOut: "2026-11-30" }];
  assert.deepEqual(Object.keys(getCheckoutAlerts(records, settings, Date.parse("2026-11-29T06:30:00Z"))), ["guest", "second"]);
  assert.deepEqual(alertsAt("2026-11-29T06:30:00Z", { ...settings, timezone: "invalid-zone" }), {});
  assert.deepEqual(alertsAt("2026-11-29T06:30:00Z", { ...settings, checkOutTimeTo: "25:00" }), {});
  assert.deepEqual(alertsAt("2026-11-29T06:30:00Z", settings, { ...booking, checkOut: "2026-02-30" }), {});
});
