"use client";

import { useCallback, useEffect, useMemo, type RefObject } from "react";

// One read cycle per screen. Changing route/property cancels the previous cycle.
export function useVisibleAutoRefresh(
  load: (quiet: boolean, signal: AbortSignal) => Promise<boolean>,
  { intervalMs, enabled = true, paused }: { intervalMs: number; enabled?: boolean; paused?: RefObject<boolean> }
) {
  const scope = useMemo(() => ({ active: false, pending: null as Promise<boolean> | null, controller: null as AbortController | null }), [load]);
  const refresh = useCallback((quiet = false): Promise<boolean> => {
    if (!scope.active) return Promise.resolve(false);
    if (scope.pending) return scope.pending;
    const controller = new AbortController();
    scope.controller = controller;
    const pending = load(quiet, controller.signal).finally(() => {
      if (scope.pending === pending) { scope.pending = null; scope.controller = null; }
    });
    scope.pending = pending;
    return pending;
  }, [load, scope]);
  const waitForRefresh = useCallback(() => scope.pending ?? Promise.resolve(false), [scope]);
  useEffect(() => {
    if (!enabled) return;
    scope.active = true;
    void refresh();
    let timer: number | undefined;
    const poll = () => {
      if (!document.hidden && !paused?.current && !scope.pending) void refresh(true);
    };
    const schedule = () => {
      window.clearInterval(timer);
      if (!document.hidden) timer = window.setInterval(poll, intervalMs);
    };
    const onVisibilityChange = () => {
      poll();
      schedule();
    };
    schedule();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      scope.active = false;
      scope.controller?.abort();
      scope.pending = null;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [enabled, intervalMs, paused, refresh, scope]);
  return { refresh, waitForRefresh };
}
