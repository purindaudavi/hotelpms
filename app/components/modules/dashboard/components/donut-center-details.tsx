"use client";

import { useEffect, useState } from "react";
import { Tooltip, useActiveTooltipDataPoints, useIsTooltipActive, usePlotArea } from "recharts";

export const donutInnerRadius = "48%";

type DonutValueKey = "room_nights" | "count" | "value";
type DonutPoint = { label: string } & Partial<Record<DonutValueKey, number>>;

export function DonutCenterTooltip() {
  const [touchScreen, setTouchScreen] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(hover: none) and (pointer: coarse)");
    const update = () => setTouchScreen(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // Keep Recharts' slice and keyboard selection, with the readout rendered in the ring.
  return <Tooltip trigger={touchScreen ? "click" : "hover"} isAnimationActive={false} content={() => null} />;
}

export function DonutCenterDetails({ data, valueKey, total, formatDetail }: {
  data: readonly DonutPoint[];
  valueKey: DonutValueKey;
  total: number;
  formatDetail: (value: number) => string;
}) {
  const active = useIsTooltipActive();
  const points = useActiveTooltipDataPoints<Record<string, unknown>>();
  const plot = usePlotArea();
  const largest = data.reduce<DonutPoint | undefined>((best, point) => {
    const value = Number(point[valueKey]);
    return Number.isFinite(value) && value > Number(best?.[valueKey] ?? 0) ? point : best;
  }, undefined);
  const hovered = points?.[0];
  const selected = active && Number.isFinite(Number(hovered?.[valueKey])) ? hovered : largest;
  const value = Number(selected?.[valueKey]);

  if (!Number.isFinite(value) || total <= 0 || !plot) return null;

  // These pies use a centred ring; size the readout from the same responsive plot and radius.
  const cx = plot.x + plot.width / 2;
  const cy = plot.y + plot.height / 2;
  const innerRadius = Math.min(plot.width, plot.height) * parseFloat(donutInnerRadius) / 200;
  const width = innerRadius * 1.6;
  const height = innerRadius * 1.3;
  const percent = `${(value / total * 100).toFixed(1)}%`;
  const detail = formatDetail(value);
  const label = selected?.label;

  return (
    <foreignObject x={cx - width / 2} y={cy - height / 2} width={width} height={height}
      className="pointer-events-none">
      <div className="flex h-full flex-col items-center justify-center gap-1 text-center leading-tight tabular-nums"
        role="status" aria-label={`${typeof label === "string" ? label + ": " : ""}${percent}, ${detail}`}>
        <p className="font-semibold text-ink" style={{ fontSize: Math.min(24, innerRadius * 0.48) }}>{percent}</p>
        <p className="w-full break-words text-slate-600" style={{ fontSize: Math.min(12, innerRadius * 0.24) }}>{detail}</p>
      </div>
    </foreignObject>
  );
}
