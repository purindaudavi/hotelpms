import { Plus } from "lucide-react";
import { usePropertyAccess } from "@/app/components/property-access-gate";
import { businessBlocksVisible } from "@/app/lib/pms-features";
import { DeskButton } from "./controls";
import { DeskTab, deskTabs } from "../types";

type FrontDeskToolbarProps = {
  tab: DeskTab;
  onTabChange: (tab: DeskTab) => void;
  sourceFilter: string;
  onSourceFilterChange: (source: string) => void;
  sources: string[];
  showSourceFilter: boolean;
  onOpenReservation: () => void;
  onOpenBusinessBlocks: () => void;
};

export function FrontDeskToolbar({
  tab,
  onTabChange,
  sourceFilter,
  onSourceFilterChange,
  sources,
  showSourceFilter,
  onOpenReservation,
  onOpenBusinessBlocks
}: FrontDeskToolbarProps) {
  const frontDesk = usePropertyAccess().role === "front_desk";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {/* Phones (under 640px): the view tabs share the full width so the page never gets wider than the screen */}
      <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
        <div className="inline-flex rounded-lg bg-slate-100 p-1 max-sm:flex max-sm:w-full max-sm:overflow-x-auto">
          {deskTabs.map((item) => (
            <button
              key={item}
              onClick={() => onTabChange(item)}
              className={`rounded-md px-4 py-2 text-sm font-semibold max-sm:flex-auto max-sm:whitespace-nowrap max-sm:px-1.5 max-sm:py-2.5 max-sm:text-xs ${tab === item ? "bg-white shadow-sm" : "text-slate-500"}`}
            >
              {item}
            </button>
          ))}
        </div>
        {showSourceFilter ? (
          <select value={sourceFilter} onChange={(event) => onSourceFilterChange(event.target.value)} className="focus-ring h-10 rounded-md border border-line bg-white px-3 text-sm max-sm:w-full">
            {sources.map((source) => (
              <option key={source}>{source}</option>
            ))}
          </select>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:flex-nowrap max-sm:[&>button]:flex-1 max-sm:[&>button]:px-2">
        <DeskButton onClick={onOpenReservation}>
          <Plus className="h-4 w-4" />
          Reservation
        </DeskButton>
        {businessBlocksVisible && !frontDesk && <DeskButton onClick={onOpenBusinessBlocks}>Business Block</DeskButton>}
      </div>
    </div>
  );
}
