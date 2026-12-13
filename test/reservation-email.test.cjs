const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

function loadEmails() {
  const calls = [];
  const properties = {
    a: { hotelName: "Palm Lodge", phone: "+94771234567", address: "Palm Street", homeCurrency: "LKR", checkInTimeFrom: "14:00", checkInTimeTo: "23:59" },
    b: { hotelName: "Hill Inn", phone: "+94772345678", address: "Hill Road", homeCurrency: "USD", checkInTimeFrom: "15:00", checkInTimeTo: "22:00" }
  };
  const filename = path.resolve(__dirname, "../app/lib/reservation-email.ts");
  const loaded = new Module(filename, module);
  loaded.require = (name) => {
    if (name === "@/app/lib/property-repository") return { readPropertyDetails: (id) => properties[id] };
    if (name === "@/app/lib/property-defaults") return { formatPropertyTimeRange: (from, to) => from + " to " + to };
    if (name === "@/app/lib/api") return { api: { post: async (url, body) => {
      calls.push({ url, body });
      return { data: { delivery: { status: "accepted", messageId: "local-test" } } };
    } }, getApiErrorMessage: () => "Test failure" };
    return module.require(name);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText, filename);
  return { ...loaded.exports, calls };
}

const booking = {
  id: "507f1f77bcf86cd799439011", propertyId: "a", resNo: "RES-TEST", guest: "Synthetic Guest",
  email: "guest@example.test", checkIn: "2026-12-20", checkOut: "2026-12-21",
  total: 100, paid: 25.50, currency: "USD", guestRemarks: "Synthetic request",
  roomType: "Double", room: "101"
};

test("every guest email identifies its saved reservation, property and booking currency", async () => {
  const emails = loadEmails();
  for (const category of ["confirmation", "check-in", "check-out", "cancellation", "reminder", "no-show", "general"]) {
    const result = await emails.sendReservationEmail(booking, category, { subject: "Synthetic subject", message: "Synthetic message" });
    assert.equal(result.ok, true);
    const { body } = emails.calls.at(-1);
    assert.equal(body.property_id, "a");
    assert.equal(body.reservation_id, booking.id);
    assert.equal(body.currency, "USD");
    assert.equal(body.template_variables.hotelName, "Palm Lodge");
    assert.equal(body.template_variables.hotelPhone, "+94771234567");
    assert.equal(body.template_variables.currency, "USD");
    assert.equal(body.template_variables.totalAmount, "100.00");
    assert.equal(body.template_variables.payment, "Balance due: USD 74.50");
  }
});

test("checkout submits an undecorated numeric total so the renderer adds its currency once", async () => {
  const emails = loadEmails();
  await emails.sendReservationEmail(booking, "check-out");
  assert.equal(emails.calls[0].url, "/mail/check-out");
  assert.equal(emails.calls[0].body.finaltotal, "100.00");
  assert.equal(emails.calls[0].body.currency, "USD");
});

test("switching properties changes email identity and uses each reservation's currency", async () => {
  const emails = loadEmails();
  await emails.sendReservationEmail(booking, "check-in");
  await emails.sendReservationEmail({ ...booking, propertyId: "b", currency: "LKR" }, "check-in");
  const first = emails.calls[0].body, second = emails.calls[1].body;
  assert.ok(first.timelocation.includes("Palm Street"));
  assert.ok(second.timelocation.includes("Hill Road"));
  assert.equal(second.template_variables.hotelName, "Hill Inn");
  assert.equal(second.template_variables.hotelPhone, "+94772345678");
  assert.equal(second.currency, "LKR");
});

test("invalid recipients and empty general messages do not send", async () => {
  const emails = loadEmails();
  assert.equal((await emails.sendReservationEmail({ ...booking, email: "invalid" }, "confirmation")).ok, false);
  assert.equal((await emails.sendReservationEmail(booking, "general", { subject: "", message: "" })).ok, false);
  assert.equal(emails.calls.length, 0);
});
