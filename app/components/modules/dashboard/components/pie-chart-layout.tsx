import type { ReactNode } from "react";

export function PieChartLayout({
  summary,
  details,
  chartClassName,
  stackOnSmallScreens = false,
  desktopLegendBesideChart = false,
  className = "xl:min-h-[310px]",
  children
}: {
  summary?: { label: string; total: number | string; totalClassName?: string };
  details: ReactNode;
  chartClassName: string;
  stackOnSmallScreens?: boolean;
  desktopLegendBesideChart?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const desktopLayout = desktopLegendBesideChart
    ? "xl:flex-wrap xl:justify-center xl:gap-x-0"
    : "xl:flex-col xl:items-stretch";
  const smallScreenLayout = stackOnSmallScreens
    ? "flex flex-col items-stretch"
    : "grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-x-3";

  return (
    <div className={`${smallScreenLayout} xl:flex ${desktopLayout} ${className}`}>
      <div className={`${stackOnSmallScreens ? "order-2 h-[230px]" : "aspect-square max-w-44 justify-self-center"} w-full min-w-0 max-xl:[&_.recharts-pie-label-text]:hidden max-xl:[&_.recharts-pie-label-line]:hidden xl:order-2 xl:aspect-auto xl:max-w-none ${chartClassName}`}>
        {children}
      </div>
      <div className={stackOnSmallScreens ? "contents" : "min-w-0 max-xl:space-y-2 xl:contents"}>
        {summary ? <div className={`${stackOnSmallScreens ? "order-1 text-center" : ""} xl:order-1 xl:text-center ${desktopLegendBesideChart ? "xl:basis-full" : ""}`}>
          <p className="text-xs text-slate-500 xl:text-sm">{summary.label}</p>
          <p className={`break-words text-2xl font-semibold xl:text-3xl ${summary.totalClassName ?? ""}`}>{summary.total}</p>
        </div> : null}
        <div className={stackOnSmallScreens ? "order-3" : "xl:order-3"}>{details}</div>
      </div>
    </div>
  );
}
