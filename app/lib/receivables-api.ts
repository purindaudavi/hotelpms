import { api, getApiErrorMessage } from "@/app/lib/api";

export type ReceivableStatus = "to_be_paid" | "paid";

export type BackendReceivable = {
  _id: string;
  invoice_id: string;
  invoice_no: string;
  reservation_no: string;
  name: string;
  email: string;
  invoice_date: string;
  due_date: string;
  invoice_value: number;
  credited_amount: number;
  paid_amount: number;
  balance_due: number;
  currency: string;
  age: number;
  status: ReceivableStatus;
};

export type ReceivableListResponse = {
  count: number;
  total: number;
  page: number;
  pages: number;
  receivables: BackendReceivable[];
};

type ReceivableFilters = {
  status?: ReceivableStatus | "all";
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  signal?: AbortSignal;
};

export async function listReceivables(propertyId: string, filters: ReceivableFilters & { page?: number; limit?: number } = {}) {
  const response = await api.get<ReceivableListResponse>("/receivables", {
    signal: filters.signal,
    params: {
      property_id: propertyId,
      status: filters.status || "all",
      search: filters.search || undefined,
      date_from: filters.dateFrom || undefined,
      date_to: filters.dateTo || undefined,
      page: filters.page,
      limit: filters.limit || 100
    }
  });
  return response.data;
}

// Fetch full pages only for exports. Never save a partial or duplicated list.
export async function listAllReceivables(propertyId: string, filters: ReceivableFilters) {
  const options = { ...filters, limit: 100 };
  const first = await listReceivables(propertyId, { ...options, page: 1 });
  const rows = [...first.receivables];
  for (let page = 2; page <= first.pages; page++) {
    const next = await listReceivables(propertyId, { ...options, page });
    if (next.page !== page || next.total !== first.total) throw new Error("Receivables changed during export.");
    rows.push(...next.receivables);
  }
  if (rows.length !== first.total || new Set(rows.map(row => row.invoice_id)).size !== first.total) {
    throw new Error("Incomplete receivables export.");
  }
  return rows;
}

export function getReceivablesApiErrorMessage(error: unknown) {
  return getApiErrorMessage(error, "Receivables could not be loaded.");
}
