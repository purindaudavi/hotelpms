import { api } from "./api";
import type { SearchGroup } from "./workspace-search";

export async function searchWorkspace(propertyId: string, q: string, recent: string[], signal: AbortSignal) {
  const response = await api.get<{ groups: SearchGroup[] }>("/search", {
    params: { property_id: propertyId, q, ...(!q && recent.length ? { recent: recent.join(",") } : {}) },
    signal
  });
  return response.data.groups;
}
