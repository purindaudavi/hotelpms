"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Info } from "lucide-react";

export function FinanceOverviewInfo() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return <div ref={container} className="sm:relative"
    onPointerEnter={event => { if (event.pointerType === "mouse") setOpen(true); }}
    onPointerLeave={event => { if (event.pointerType === "mouse" && !container.current?.contains(document.activeElement)) setOpen(false); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false); }}>
    <button type="button" aria-label="About these figures" aria-expanded={open} aria-controls={open ? id : undefined} aria-describedby={open ? id : undefined}
      onClick={() => setOpen(true)} onFocus={() => setOpen(true)}
      className="inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-500 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500">
      <Info aria-hidden="true" className="h-4 w-4" /><span className="hidden sm:inline">About these figures</span>
    </button>
    {open ? <div className="absolute left-0 right-0 top-full z-30 max-w-[calc(100vw-2rem)] pt-2 sm:right-auto sm:w-80">
      <div id={id} role="tooltip" className="space-y-2 rounded-lg border border-line bg-white p-4 text-sm text-slate-600 shadow-panel">
        <p className="font-semibold text-ink">About these figures</p>
        <p>Payments posted are recorded guest receipts, before completed refunds.</p>
        <p>Pending requests do not count as money withdrawn.</p>
        <p>These figures do not represent a bank balance.</p>
        <p>Each currency is shown separately. Selecting a currency does not convert amounts.</p>
      </div>
    </div> : null}
  </div>;
}
