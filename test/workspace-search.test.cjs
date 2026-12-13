const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), Module = require("node:module"), ts = require("typescript");
function compile(relative, mocks = {}) {
  const filename = path.resolve(__dirname, relative), loaded = new Module(filename, module);
  loaded.require = name => Object.hasOwn(mocks, name) ? mocks[name] : module.require(name);
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
  return loaded.exports;
}
const search = compile("../app/lib/workspace-search.ts");
const record = { kind: "reservation", id: "123456789012345678901234", title: "Private guest name", path: "reservation/bookings/RES-1", description: "Guest contact" };

test("search remains Owner/Admin only until department permissions are reviewed", () => {
  for (const role of ["owner", "administrator"]) assert.equal(search.canUseWorkspaceSearch(role), true);
  for (const role of [null, "front_desk", "housekeeping", "finance", "demo", "admin", "developer", "member"]) assert.equal(search.canUseWorkspaceSearch(role), false);
});
test("recent history stores references only, is bounded, and separates hotel and account", () => {
  const recent = Array.from({ length: 8 }, (_, i) => `guest:${String(i).padStart(24, "0")}`);
  const updated = search.rememberSearchItem(recent, record);
  assert.equal(updated.length, 8);
  assert.equal(updated[0], `reservation:${record.id}`);
  assert.ok(!JSON.stringify(updated).includes("Private"));
  assert.equal(search.rememberSearchItem(updated, record).length, 8);
  assert.deepEqual(search.rememberSearchItem(updated, { ...record, kind: "page" }), updated);
  assert.notEqual(search.searchHistoryKey("hotel-one", "user-one"), search.searchHistoryKey("hotel-two", "user-one"));
  assert.notEqual(search.searchHistoryKey("hotel-one", "user-one"), search.searchHistoryKey("hotel-one", "user-two"));
});
test("reopening search restores the newest eight distinct valid references from saved history", async () => {
  const history = Array.from({ length: 9 }, (_, i) => `invoice:${String(9 - i).padStart(24, "0")}`);
  const calls = [];
  const api = { async get(url, { params }) { calls.push(params); return { data: { groups: [] } }; } };
  const client = compile("../app/lib/workspace-search-api.ts", { "./api": { api } });

  for (const count of [4, 8, 9]) {
    const saved = JSON.stringify([history[0], "invalid", ...history.slice(0, count)]);
    const recent = search.parseRecentSearch(saved);
    await client.searchWorkspace("hotel-one", "", recent, new AbortController().signal);
    assert.deepEqual(calls.at(-1), {
      property_id: "hotel-one", q: "", latest: "1", recent: history.slice(0, Math.min(count, 8)).join(",")
    });
  }
});
test("corrupt and forged recent history cannot introduce destinations or record data", () => {
  for (const value of [null, "broken", "{}", '["https://example.test", {"path":"settings/users"}, "guest:wrong"]']) assert.deepEqual(search.parseRecentSearch(value), []);
  assert.deepEqual(search.parseRecentSearch(JSON.stringify([`reservation:${record.id}`, `reservation:${record.id}`, "guest:wrong"])), [`reservation:${record.id}`]);
});
test("page and shortcut search matches multiple words across title and section", () => {
  const items = [{ ...record, title: "Room and Rates", description: "Channel Manager" }, { ...record, title: "Rates", description: "Room & Rates" }];
  assert.deepEqual(search.filterSearchItems(items, "channel rates"), [items[0]]);
  assert.equal(search.filterSearchItems(items, "  ROOM  ").length, 2);
  assert.equal(search.filterSearchItems(items, "absent").length, 0);
});
test("search API scopes every request, forwards cancellation, and keeps history out of typed queries", async () => {
  const calls = [], controller = new AbortController();
  const api = { async get(url, config) { calls.push({ url, ...config }); return { data: { groups: [] } }; } };
  const client = compile("../app/lib/workspace-search-api.ts", { "./api": { api } });
  await client.searchWorkspace("hotel-one", "Asha", [`reservation:${record.id}`], controller.signal);
  await client.searchWorkspace("hotel-two", "", [`reservation:${record.id}`], controller.signal);
  assert.equal(calls[0].url, "/search");
  assert.deepEqual(calls[0].params, { property_id: "hotel-one", q: "Asha" });
  // An empty search also asks for the newest reservations and invoices; typed searches never do.
  assert.deepEqual(calls[1].params, { property_id: "hotel-two", q: "", latest: "1", recent: `reservation:${record.id}` });
  assert.equal(calls[0].signal, controller.signal);
});
