"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CheckoutAlert } from "@/app/lib/checkout-alerts";

export function CheckoutAlertIndicator({ alert, className = "" }: { alert?: CheckoutAlert; className?: string }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  useLayoutEffect(() => {
    if (!open || !trigger.current || !tooltip.current) return;
    const anchor = trigger.current.getBoundingClientRect();
    const panel = tooltip.current.getBoundingClientRect();
    setPosition({
      left: Math.max(8, Math.min(anchor.right - panel.width, window.innerWidth - panel.width - 8)),
      top: Math.max(8, anchor.bottom + panel.height + 8 <= window.innerHeight ? anchor.bottom + 8 : anchor.top - panel.height - 8)
    });
  }, [open, alert]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  if (!alert) return null;
  return <>
    <button
      ref={trigger}
      type="button"
      aria-label={alert.title + ". Due " + alert.deadline + ". " + alert.message}
      aria-describedby={open ? id : undefined}
      className={"focus-ring inline-grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-white bg-red-600 text-xs font-extrabold leading-none text-white shadow-sm " + className}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onClick={(event) => { event.stopPropagation(); setOpen(true); }}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setOpen(false); } }}
    >!</button>
    {open ? createPortal(
      <div ref={tooltip} id={id} role="tooltip" className="pointer-events-none fixed z-[100] w-72 max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-white p-3 text-left text-xs font-normal leading-5 text-slate-600 shadow-lg" style={position}>
        <p className="font-semibold text-red-600">{alert.title}</p>
        <p className="mt-1">Due {alert.deadline}</p>
        <p className="mt-1">{alert.message}</p>
      </div>,
      document.body
    ) : null}
  </>;
}
