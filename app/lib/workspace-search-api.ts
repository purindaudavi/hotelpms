import { api } from "./api";
import type { SearchGroup } from "./workspace-search";

export async function searchWorkspace(propertyId: string, q: string, recent: string[], signal: AbortSignal) {
  const response = await api.get<{ groups: SearchGroup[] }>("/search", {
    // With nothing typed, also ask for the newest reservations and invoices (latest=1).
    params: { property_id: propertyId, q, ...(!q ? { latest: "1" } : {}), ...(!q && recent.length ? { recent: recent.join(",") } : {}) },
    signal
  });
  return response.data.groups;
}
