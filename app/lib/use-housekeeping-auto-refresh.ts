"use client";

import type { RefObject } from "react";
import { useVisibleAutoRefresh } from "./use-visible-auto-refresh";

export function useHousekeepingAutoRefresh(
  load: (quiet: boolean, signal: AbortSignal) => Promise<boolean>,
  paused: RefObject<boolean>
) {
  return useVisibleAutoRefresh(load, { intervalMs: 30_000, paused });
}
