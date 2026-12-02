import type { PropertyRole } from "./property-workspaces";

const frontDeskPages = new Set(["dashboard", "front-desk", "reservation/bookings", "reservation/create-event", "reservation/cross-booking", "reservation/arrivals", "reservation/departures", "reservation/in-house", "reservation/travel-agents", "rooms-rates/rooms", "rooms-rates/rates", "rooms-rates/inventory", "housekeeping/board", "housekeeping/information", "financials/invoices"]);
export function canOpenPropertyPage(role: PropertyRole | "demo" | null, permissions: string[], path: string) {
  if (!["owner", "administrator", "front_desk", "housekeeping", "finance", "demo"].includes(role || "")) return false;
  // Temporarily hide the unfinished import feature from navigation and direct URLs.
  if (path === "settings/data-import") return false;
  if (path === "ibe") return role === "demo" || permissions.includes("ibe.manage");
  if (path === "settings/activity-logs") return role === "owner" || role === "administrator";
  if (path === "money-requests") return ["owner", "administrator", "finance", "front_desk", "housekeeping"].includes(role || "");
  if (path === "financials-2") return ["owner", "administrator", "finance"].includes(role || "");
  if (path === "night-audit") return ["owner", "administrator", "finance"].includes(role || "") || (role === "front_desk" && permissions.includes("night-audit.run"));
  if (role === "demo" || (["owner", "administrator"].includes(role || "") && permissions.includes("operations.manage"))) return true;
  if (role === "housekeeping") return ["dashboard", "housekeeping/board"].includes(path);
  if (role === "finance") { const parts = path.split("/"); const section = parts.slice(0, 2).join("/"); return ["dashboard", "reports", "night-audit", "reservation/bookings"].includes(path) || (parts.length === 3 && section === "reservation/bookings") || (parts.length <= 3 && ["financials/transactions", "financials/invoices", "financials/credit-notes", "financials/refunds", "financials/withdrawals", "financials/purchases", "financials/expenses", "financials/payables", "financials/receivables", "financials/profit-loss"].includes(section)); }
  const parts = path.split("/").filter(Boolean);
  const recordPage = parts.length === 3 && ["reservation/bookings", "financials/invoices"].includes(parts.slice(0, 2).join("/"));
  return role === "front_desk" && (frontDeskPages.has(path) || recordPage);
}
