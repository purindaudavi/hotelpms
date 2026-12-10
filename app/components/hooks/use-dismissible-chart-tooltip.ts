"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";

export function useDismissibleChartTooltip() {
  const chartRef = useRef<HTMLDivElement>(null);
  const [allowed, setAllowed] = useState(true);
  const [trigger, setTrigger] = useState<"hover" | "click">("hover");

  useEffect(() => {
    const dismissOutside = (event: PointerEvent) => {
      if (!chartRef.current?.contains(event.target as Node)) setAllowed(false);
    };
    document.addEventListener("pointerdown", dismissOutside, true);
    return () => document.removeEventListener("pointerdown", dismissOutside, true);
  }, []);

  const allowTooltip = () => setAllowed(true);
  return {
    active: allowed ? undefined : false,
    trigger,
    containerProps: {
      ref: chartRef,
      onPointerEnter: (event: ReactPointerEvent<HTMLDivElement>) => {
        if (event.pointerType !== "touch") setTrigger("hover");
        allowTooltip();
      },
      onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
        // Recharts' click trigger lets a touch tap select a new point after dismissal.
        setTrigger(event.pointerType === "touch" ? "click" : "hover");
        allowTooltip();
      },
      onFocus: allowTooltip,
      onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
          setTrigger("hover");
          allowTooltip();
        }
      }
    }
  };
}
