"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { loadCurrentSessionUser } from "@/app/lib/current-user";
import { playNotificationSound, unlockNotificationSound } from "@/app/lib/notification-sound";

export function useNotificationSound() {
  const [enabled, setEnabled] = useState(true);
  const preference = useRef("");
  const enabledRef = useRef(true);

  useEffect(() => {
    preference.current = `staypilot:${loadCurrentSessionUser().id}:notification-sound`;
    const sync = () => {
      try { enabledRef.current = localStorage.getItem(preference.current) !== "off"; }
      catch { enabledRef.current = true; }
      setEnabled(enabledRef.current);
    };
    sync();
    const unlock = () => { if (enabledRef.current) void unlockNotificationSound(); };
    const storage = (event: StorageEvent) => { if (event.key === preference.current) sync(); };
    document.addEventListener("click", unlock, { passive: true });
    document.addEventListener("keydown", unlock);
    window.addEventListener("storage", storage);
    return () => {
      document.removeEventListener("click", unlock);
      document.removeEventListener("keydown", unlock);
      window.removeEventListener("storage", storage);
    };
  }, []);

  const toggle = useCallback(() => {
    const next = !enabledRef.current;
    enabledRef.current = next; setEnabled(next);
    try { localStorage.setItem(preference.current, next ? "on" : "off"); } catch { /* Keep the session preference if storage is unavailable. */ }
    if (next) void unlockNotificationSound();
  }, []);
  const play = useCallback(() => { if (enabledRef.current) playNotificationSound(); }, []);
  return { enabled, toggle, play };
}
