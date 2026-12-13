"use client";

import { useEffect, useState } from "react";

type ListFilters<Status extends string> = {
  status: Status;
  search: string;
  dateFrom: string;
  dateTo: string;
};

type ListQuery<Status extends string> = ListFilters<Status> & {
  page: number;
  limit: number;
  reservationId?: string;
  signal: AbortSignal;
};

type PageInfo = { page: number; pages: number; total: number };

export function useFinancialList<Status extends string, Result extends PageInfo>({
  propertyId, reservationId, initialSearch = "", initialStatus, request, errorMessage
}: {
  propertyId: string;
  reservationId?: string;
  initialSearch?: string;
  initialStatus: Status;
  request: (propertyId: string, query: ListQuery<Status>) => Promise<Result>;
  errorMessage: (error: unknown) => string;
}) {
  const [query, setQuery] = useState({
    search: initialSearch, status: initialStatus, dateFrom: "", dateTo: "",
    page: 1, limit: 10, debounce: false
  });
  const [result, setResult] = useState<{ query: typeof query; data?: Result; error?: string }>();
  // A pending search or page change must never show the previous query's rows.
  const current = result?.query === query ? result : undefined;
  const { search, status, dateFrom, dateTo, limit } = query;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const { debounce, ...params } = query;
    async function load() {
      try {
        const data = await request(propertyId, {
          ...params, reservationId, search: params.search.trim(), signal
        });
        if (signal.aborted) return;
        // A payment or status change can remove the last row on this page.
        const lastPage = Math.max(1, data.pages);
        if (params.page > lastPage) {
          setQuery(previous => previous === query ? { ...previous, page: lastPage, debounce: false } : previous);
          return;
        }
        setResult({ query, data });
      } catch (failure) {
        if (!signal.aborted) setResult({ query, error: errorMessage(failure) });
      }
    }
    const timer = window.setTimeout(load, debounce ? 250 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [propertyId, reservationId, query, request, errorMessage]);

  function filter(changes: Partial<ListFilters<Status>>) {
    setQuery(previous => ({ ...previous, ...changes, page: 1, debounce: changes.search !== undefined }));
  }

  return {
    data: current?.data,
    error: current?.error,
    loading: !current,
    refresh: () => setQuery(previous => ({ ...previous, debounce: false })),
    refreshFromStart: () => setQuery(previous => ({ ...previous, page: 1, debounce: false })),
    filters: {
      search, status, dateFrom, dateTo,
      onSearch: (search: string) => filter({ search }),
      onStatus: (status: Status) => filter({ status }),
      onDateFrom: (dateFrom: string) => filter({ dateFrom }),
      onDateTo: (dateTo: string) => filter({ dateTo })
    },
    pagination: {
      total: current?.data?.total ?? 0,
      page: current?.data?.page ?? 1,
      pages: current?.data?.pages,
      rowsPerPage: limit,
      onPageChange: (page: number) => setQuery(previous => ({ ...previous, page, debounce: false })),
      onRowsPerPageChange: (limit: number) => setQuery(previous => ({ ...previous, limit }))
    }
  };
}
