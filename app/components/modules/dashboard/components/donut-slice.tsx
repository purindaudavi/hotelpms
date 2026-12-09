"use client";

import { useEffect, useRef, useState } from "react";
import { Sector, useIsTooltipActive, type PieSectorShapeProps } from "recharts";

// Extra outer radius, in pixels, for the selected slice across dashboard donuts.
export const donutActiveExpansion = 2;
export const donutHoverDuration = 180;

function DonutSlice({ isActive, outerRadius, ...props }: PieSectorShapeProps) {
  const tooltipActive = useIsTooltipActive();
  const selected = isActive && tooltipActive;
  const [expansion, setExpansion] = useState(0);
  const currentExpansion = useRef(0);

  useEffect(() => {
    const target = selected ? donutActiveExpansion : 0;
    const start = currentExpansion.current;
    if (start === target) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      currentExpansion.current = target;
      setExpansion(target);
      return;
    }

    const started = performance.now();
    let frame: number;
    const animate = (now: number) => {
      const progress = Math.min((now - started) / donutHoverDuration, 1);
      const eased = progress * progress * (3 - 2 * progress);
      const next = start + (target - start) * eased;
      currentExpansion.current = next;
      setExpansion(next);
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [selected]);

  return <Sector {...props} outerRadius={outerRadius + expansion} className="cursor-pointer" />;
}

export function renderDonutSlice(props: PieSectorShapeProps) {
  return <DonutSlice {...props} />;
}
