"use client";

import { isAxiosError } from "axios";
import { useCallback, useEffect, useMemo, useState } from "react";
import { currentPropertyDate, property } from "@/app/data/pms-data";
import { getDashboardApiErrorMessage, getDashboardSummary, type DashboardSummary } from "@/app/lib/dashboard-api";
import { useVisibleAutoRefresh } from "@/app/lib/use-visible-auto-refresh";
import { createDemoDashboardSummary } from "./demo-data";
import type { DashboardProps, DashboardRangeKey, DashboardRanges, LoadDashboardRange } from "./types";

const refreshIntervalMs = 60_000;

export function useDashboardData({ propertyId, setToast, demoMode }: DashboardProps & { demoMode: boolean }) {
  const [liveData, setLiveData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const demoData = useMemo(() => createDemoDashboardSummary(property.systemDate), []);
  const scope = useMemo(() => ({
    ranges: {} as DashboardRanges,
    pendingRanges: new Map<DashboardRangeKey, AbortController>()
  }), [propertyId, demoMode]);
  const [rangeStore, setRangeStore] = useState<{ scope: typeof scope; ranges: DashboardRanges }>();
  const ranges = rangeStore?.scope === scope ? rangeStore.ranges : {};

  const loadLiveData = useCallback(async (quiet: boolean, signal: AbortSignal) => {
    if (!quiet) setLoading(true);
    try {
      const asOf = currentPropertyDate();
      const summary = await getDashboardSummary(propertyId, asOf, property.currency, undefined, signal);
      if (signal.aborted) return false;
      const selected = (Object.entries(scope.ranges) as Array<[DashboardRangeKey, DashboardSummary]>)
        .filter(([chart]) => !scope.pendingRanges.has(chart));
      const queries = new Map<string, Promise<DashboardSummary>>();
      const rangeRequests = selected.map(([, { period }]) => {
        const key = period.date_from + "/" + period.date_to;
        const existing = queries.get(key);
        if (existing) return existing;
        const request = getDashboardSummary(propertyId, asOf, property.currency, period, signal);
        queries.set(key, request);
        return request;
      });
      const filtered = await Promise.allSettled(rangeRequests);
      if (signal.aborted) return false;

      const updated: DashboardRanges = {};
      let someChartsFailed = false;
      selected.forEach(([chart, previous], index) => {
        // A selection made while polling takes precedence over the refresh result.
        if (scope.ranges[chart] !== previous || scope.pendingRanges.has(chart)) return;
        const next = filtered[index];
        if (next.status === "fulfilled") updated[chart] = next.value;
        else someChartsFailed = true;
      });
      if (Object.keys(updated).length) {
        scope.ranges = { ...scope.ranges, ...updated };
        setRangeStore({ scope, ranges: scope.ranges });
      }
      setLiveData(summary);
      const warning = someChartsFailed ? "Some charts could not refresh. They show their last available data." : "";
      setError(warning);
      if (!quiet) setToast(warning || "Dashboard loaded from MongoDB");
      return !someChartsFailed;
    } catch (requestError) {
      if (signal.aborted) return false;
      const message = getDashboardApiErrorMessage(requestError);
      if (isAxiosError(requestError) && [401, 403].includes(requestError.response?.status ?? 0)) setLiveData(null);
      setError(message);
      if (!quiet) setToast(message);
      return false;
    } finally {
      if (!signal.aborted && !quiet) setLoading(false);
    }
  }, [propertyId, scope, setToast]);

  const { refresh } = useVisibleAutoRefresh(loadLiveData, { enabled: !demoMode, intervalMs: refreshIntervalMs });

  useEffect(() => () => {
    for (const request of scope.pendingRanges.values()) request.abort();
    scope.pendingRanges.clear();
  }, [scope]);

  const loadRangeData: LoadDashboardRange = useCallback(async (chart, period) => {
    scope.pendingRanges.get(chart)?.abort();
    const request = new AbortController();
    scope.pendingRanges.set(chart, request);
    try {
      const summary = demoMode
        ? createDemoDashboardSummary(property.systemDate, period)
        : await getDashboardSummary(propertyId, currentPropertyDate(), property.currency, period, request.signal);
      if (request.signal.aborted) return;
      scope.ranges = { ...scope.ranges, [chart]: summary };
      setRangeStore({ scope, ranges: scope.ranges });
    } catch (requestError) {
      if (request.signal.aborted) return;
      const message = getDashboardApiErrorMessage(requestError);
      setToast(message);
      throw new Error(message);
    } finally {
      if (scope.pendingRanges.get(chart) === request) scope.pendingRanges.delete(chart);
    }
  }, [demoMode, propertyId, scope, setToast]);

  const propertyData = liveData?.property_id === propertyId ? liveData : null;
  return { data: demoMode ? demoData : propertyData, ranges, loading, error, refresh, loadRangeData };
}
