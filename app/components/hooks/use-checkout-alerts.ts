"use client";

import { useEffect, useMemo, useState } from "react";
import type { Reservation } from "@/app/data/pms-data";
import { getCheckoutAlerts } from "@/app/lib/checkout-alerts";
import { getPropertyRecord, propertyBrandChangedEvent } from "@/app/lib/property-api";
import { blankPropertyDetails } from "@/app/lib/property-defaults";
import type { PropertyDetails } from "../modules/settings/property/property-types";

export function useCheckoutAlerts(propertyId: string, reservations: Reservation[]) {
  const [settings, setSettings] = useState<{ propertyId: string; details: PropertyDetails } | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    let loading = false;
    async function refresh() {
      setNow(Date.now());
      if (loading) return;
      loading = true;
      try {
        const record = await getPropertyRecord(propertyId, blankPropertyDetails());
        if (active) setSettings({ propertyId, details: record.details });
      } catch {
        // Keep the last successfully loaded checkout policy during a temporary outage.
      } finally {
        loading = false;
      }
    }
    function onPropertyChange(event: Event) {
      if ((event as CustomEvent<{ propertyId: string }>).detail?.propertyId === propertyId) void refresh();
    }
    function onVisibilityChange() {
      if (document.visibilityState === "visible") void refresh();
    }
    function tick() {
      if (document.visibilityState === "visible") setNow(Date.now());
    }

    void refresh();
    const timer = window.setInterval(tick, 60_000);
    window.addEventListener("focus", refresh);
    window.addEventListener(propertyBrandChangedEvent, onPropertyChange);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(propertyBrandChangedEvent, onPropertyChange);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [propertyId]);

  return useMemo(() => settings?.propertyId === propertyId && now !== null
    ? getCheckoutAlerts(reservations, settings.details, now)
    : {}, [propertyId, reservations, settings, now]);
}
