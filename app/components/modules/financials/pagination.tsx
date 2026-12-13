import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

export function Pagination({
  total,
  page,
  pages,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange
}: {
  total: number;
  page: number;
  pages?: number;
  rowsPerPage: number;
  onPageChange: (page: number) => void;
  onRowsPerPageChange: (rows: number) => void;
}) {
  const totalPages = pages ?? Math.max(1, Math.ceil(total / rowsPerPage));
  const start = total === 0 ? 0 : (page - 1) * rowsPerPage + 1;
  const end = Math.min(total, page * rowsPerPage);

  return (
    <div className="flex flex-wrap items-center justify-end gap-3 pt-4 text-sm text-slate-500">
      <span aria-live="polite">{start}-{end} of {total}</span>
      <label className="flex items-center gap-2">
        Rows per page
        <select
          aria-label="Rows per page"
          value={rowsPerPage}
          onChange={(event) => {
            onRowsPerPageChange(Number(event.target.value));
            onPageChange(1);
          }}
          className="focus-ring h-10 rounded-md border border-line bg-white px-3 text-ink"
        >
          {[5, 10, 25, 50, 100].map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </label>
      <span className="font-semibold text-ink">{page} / {totalPages}</span>
      <div className="flex items-center gap-1">
        <PagerButton label="First page" disabled={page <= 1} onClick={() => onPageChange(1)}>
          <ChevronsLeft className="h-4 w-4" />
        </PagerButton>
        <PagerButton label="Previous page" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft className="h-4 w-4" />
        </PagerButton>
        <PagerButton label="Next page" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          <ChevronRight className="h-4 w-4" />
        </PagerButton>
        <PagerButton label="Last page" disabled={page >= totalPages} onClick={() => onPageChange(totalPages)}>
          <ChevronsRight className="h-4 w-4" />
        </PagerButton>
      </div>
    </div>
  );
}

function PagerButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid h-9 w-9 place-items-center rounded-md border border-line bg-white text-slate-600 disabled:opacity-40">
      {children}
    </button>
  );
}
