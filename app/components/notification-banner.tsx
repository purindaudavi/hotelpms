"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, BookOpenCheck, X } from "lucide-react";
import type { PmsNotification } from "@/app/lib/notifications-api";

const displayMs = 6000;
const exitMs = 160;

export function NotificationBanner({ notification, paused, onOpen, onDismiss, onSound }: {
  notification: PmsNotification;
  paused: boolean;
  onOpen: (notification: PmsNotification) => void;
  onDismiss: (id: string) => void;
  onSound: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const remaining = useRef(displayMs);
  const sounded = useRef(false);
  const leavingRef = useRef(false);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismiss = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true; setLeaving(true);
    exitTimer.current = setTimeout(() => onDismiss(notification.id), exitMs);
  }, [notification.id, onDismiss]);

  useEffect(() => {
    const sync = () => setVisible(!document.hidden);
    sync(); document.addEventListener("visibilitychange", sync);
    return () => { document.removeEventListener("visibilitychange", sync); if (exitTimer.current) clearTimeout(exitTimer.current); };
  }, []);
  useEffect(() => {
    if (!visible || paused || sounded.current) return;
    sounded.current = true; onSound();
  }, [onSound, paused, visible]);
  useEffect(() => {
    if (!visible || paused || hovered || focused || leaving) return;
    const started = performance.now();
    const timer = setTimeout(dismiss, remaining.current);
    return () => { clearTimeout(timer); remaining.current = Math.max(0, remaining.current - (performance.now() - started)); };
  }, [dismiss, focused, hovered, leaving, paused, visible]);

  if (!visible || paused) return null;
  const Icon = notification.type === "booking" ? BookOpenCheck : Bell;
  return createPortal(<div className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"><aside role="status" aria-live="polite" aria-atomic="true" data-leaving={leaving}
    className="notification-banner pointer-events-auto absolute right-3 w-[min(380px,calc(100vw-1.5rem))] rounded-xl border border-line bg-white text-ink shadow-panel sm:right-5"
    style={{ top: "calc(env(safe-area-inset-top, 0px) + 88px)" }}
    onPointerEnter={event => { if (event.pointerType === "mouse") setHovered(true); }} onPointerLeave={event => { if (event.pointerType === "mouse") setHovered(false); }}
    onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setFocused(false); }}
    onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); dismiss(); } }}>
    <button type="button" disabled={leaving} onClick={() => { dismiss(); onOpen(notification); }}
      className="flex w-full items-start gap-3 rounded-xl p-4 pr-12 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">
      <span className="property-accent-soft property-accent-text grid h-9 w-9 shrink-0 place-items-center rounded-lg"><Icon aria-hidden="true" className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1"><span className="line-clamp-2 break-words text-sm font-semibold">{notification.title}</span>
        <span className="mt-1 line-clamp-3 break-words text-xs leading-relaxed text-slate-600">{notification.message}</span>
        <span className="property-accent-text mt-2 block text-xs font-medium">Open details</span>
      </span>
    </button>
    <button type="button" aria-label="Dismiss notification banner" disabled={leaving} onClick={dismiss}
      className="absolute right-1.5 top-1.5 grid h-9 w-9 place-items-center rounded-md text-slate-500 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"><X aria-hidden="true" className="h-4 w-4" /></button>
  </aside></div>, document.body);
}
