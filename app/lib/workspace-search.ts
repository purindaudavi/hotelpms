export type SearchRecordKind = "reservation" | "guest" | "invoice" | "room";
export type SearchItem = {
  kind: SearchRecordKind | "page" | "action";
  id: string;
  title: string;
  description: string;
  meta?: string;
  badge?: string;
  path: string;
};
export type SearchGroup = { key: string; label: string; items: SearchItem[] };

export function canUseWorkspaceSearch(role: string | null) {
  return role === "owner" || role === "administrator";
}

export function filterSearchItems(items: SearchItem[], query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(item => words.every(word => `${item.title} ${item.description} ${item.meta || ""}`.toLowerCase().includes(word)));
}

// Store references only; names, contact details and paths are resolved again
// by the server each time the popup is opened.
export function parseRecentSearch(value: string | null): string[] {
  try {
    const parsed: unknown = JSON.parse(value || "[]");
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((key): key is string => typeof key === "string" && /^(reservation|guest|invoice|room):[a-f\d]{24}$/.test(key)))].slice(0, 8);
  } catch { return []; }
}

export function rememberSearchItem(recent: string[], item: SearchItem) {
  const key = `${item.kind}:${item.id}`;
  if (!/^(reservation|guest|invoice|room):[a-f\d]{24}$/.test(key)) return recent;
  return [key, ...recent.filter(value => value !== key)].slice(0, 8);
}

export function searchHistoryKey(propertyId: string, userId: string) {
  return `staypilot:search:${encodeURIComponent(userId)}:${encodeURIComponent(propertyId)}`;
}
