"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BedDouble, CalendarDays, FileText, LayoutGrid, LoaderCircle, Plus, Search, UserRound, type LucideIcon } from "lucide-react";
import { navigation } from "@/app/data/pms-data";
import { usePropertyAccess } from "@/app/components/property-access-gate";
import { canOpenPropertyPage } from "@/app/lib/property-permissions";
import { getApiErrorMessage } from "@/app/lib/api";
import { searchWorkspace } from "@/app/lib/workspace-search-api";
import { canUseWorkspaceSearch, filterSearchItems, parseRecentSearch, rememberSearchItem, searchHistoryKey, type SearchGroup, type SearchItem } from "@/app/lib/workspace-search";

type Props = { propertyId: string; hotelName: string; userId: string; onReopen: () => void };

export function WorkspaceSearch(props: Props) {
  const access = usePropertyAccess();
  return canUseWorkspaceSearch(access.role) ? <OwnerAdminSearch key={`${props.propertyId}:${props.userId}:${access.role}`} {...props} /> : null;
}

const quickActions: SearchItem[] = [
  { kind: "action", id: "new-reservation", title: "New reservation", description: "Create a booking", path: "reservation/bookings?action=new-reservation" },
  { kind: "action", id: "arrivals", title: "Today's arrivals", description: "Open the arrivals list", path: "reservation/arrivals" },
  { kind: "action", id: "departures", title: "Today's departures", description: "Open the departures list", path: "reservation/departures" },
  { kind: "action", id: "in-house", title: "In-house guests", description: "View guests currently checked in", path: "reservation/in-house" },
  { kind: "action", id: "housekeeping", title: "Housekeeping board", description: "View room cleaning and assignments", path: "housekeeping/board" },
  { kind: "action", id: "invoices", title: "Invoices", description: "Find guest bills and record payments", path: "financials/invoices" }
];
const defaultPages = new Set(["dashboard", "front-desk", "rooms-rates/rooms", "financials-2", "reports", "settings/property"]);
const itemKey = (item: SearchItem) => `${item.kind}:${item.id}`;
// Rows use the same icon as their page in the sidebar (a sub-page's own icon wins over its group's).
const pageIcons = new Map<string, LucideIcon>(navigation.flatMap(group => [[group.path, group.icon] as const, ...(group.children || []).map(page => [page.path, page.icon] as const)]));
// Quick actions that need their own icon instead of their page's.
const actionIcons: Record<string, LucideIcon> = { "new-reservation": Plus };
const recordIcons: Record<string, LucideIcon> = { reservation: CalendarDays, guest: UserRound, invoice: FileText, room: BedDouble };
const itemIcon = (item: SearchItem) => recordIcons[item.kind] || (item.kind === "action" ? actionIcons[item.id] : undefined) || pageIcons.get(item.path.split("?")[0]) || LayoutGrid;

function OwnerAdminSearch({ propertyId, hotelName, userId, onReopen }: Props) {
  const access = usePropertyAccess();
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [records, setRecords] = useState<SearchGroup[]>([]);
  const [activeKey, setActiveKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const historyKey = searchHistoryKey(propertyId, userId);
  const term = query.trim();
  const allowed = (path: string) => canOpenPropertyPage(access.role, access.permissions, path.split("?")[0]);
  const pages = useMemo<SearchItem[]>(() => navigation.flatMap(group => (group.children || [group]).map(page => ({
    kind: "page" as const, id: page.path, title: page.path === "financials-2" ? "Financials overview" : page.title,
    description: group.children ? group.title : "Hotel workspace", path: page.path
  }))), []);
  const groups: SearchGroup[] = denied ? [] : [
    { key: "actions", label: "Quick actions", items: filterSearchItems(quickActions.filter(item => allowed(item.path)), term) },
    ...(!term ? records : []),
    { key: "pages", label: "Pages", items: filterSearchItems(pages.filter(item => allowed(item.path) && (term || defaultPages.has(item.path))), term) },
    ...(term.length >= 2 ? records : [])
  ].map(group => ({ ...group, items: group.items.filter(item => allowed(item.path)) })).filter(group => group.items.length);
  const items = groups.flatMap(group => group.items);
  const activeIndex = Math.max(0, items.findIndex(item => itemKey(item) === activeKey));
  const active = items[activeIndex];
  const activeId = active ? `${listId}-option-${activeIndex}` : undefined;

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing) return;
      const target = event.target as HTMLElement | null;
      const editing = target?.closest("input, textarea, select, [contenteditable='true']");
      const command = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k";
      const slash = event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !editing;
      if (!(command || slash) || (document.querySelector("dialog[open]") && !dialogRef.current?.open)) return;
      event.preventDefault();
      setOpen(value => command ? !value : true);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery(""); setRecords([]); setActiveKey(""); setError(""); setDenied(false);
    try { setRecent(parseRecentSearch(window.sessionStorage.getItem(historyKey))); } catch { setRecent([]); }
    const dialog = dialogRef.current;
    dialog?.showModal();
    inputRef.current?.focus();
    const { overflow: previousOverflow, paddingRight: previousPaddingRight } = document.body.style;
    // Hiding the page scrollbar makes the page wider, so fill its space with padding to stop the page shifting right.
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${parseFloat(getComputedStyle(document.body).paddingRight) + scrollbarWidth}px`;
    document.body.style.overflow = "hidden";
    return () => { dialog?.close(); document.body.style.overflow = previousOverflow; document.body.style.paddingRight = previousPaddingRight; };
  }, [open, historyKey]);

  useEffect(() => {
    setRecords([]); setError(""); setActiveKey("");
    if (!open || (term && term.length < 2) || (!term && !recent.length)) { setLoading(false); return; }
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      void searchWorkspace(propertyId, term, recent, controller.signal).then(result => {
        if (current) setRecords(result);
      }).catch(failure => {
        if (!current || controller.signal.aborted) return;
        const status = failure?.response?.status;
        if (status === 401 || status === 403) setDenied(true);
        setError(getApiErrorMessage(failure, "Unable to search hotel records. Please retry."));
      }).finally(() => { if (current) setLoading(false); });
    }, term ? 250 : 0);
    return () => { current = false; window.clearTimeout(timer); controller.abort(); };
  }, [open, propertyId, term, recent, attempt]);

  useEffect(() => {
    if (open && activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [open, activeId, active?.id]);

  function choose(item: SearchItem) {
    if (!allowed(item.path)) return;
    const nextRecent = rememberSearchItem(recent, item);
    try { window.sessionStorage.setItem(historyKey, JSON.stringify(nextRecent)); } catch { /* Search also works without browser storage. */ }
    setRecent(nextRecent);
    setOpen(false);
    const href = `/properties/${encodeURIComponent(propertyId)}/${item.path}`;
    if (`${window.location.pathname}${window.location.search}` === href) onReopen();
    else router.push(href);
  }

  return <>
    <button type="button" aria-label="Search" aria-haspopup="dialog" aria-expanded={open} title="Search hotel (Ctrl+K)" onClick={() => setOpen(true)} className="grid h-9 w-9 place-items-center rounded-md border border-line bg-white text-slate-700 hover:bg-slate-50">
      <Search className="h-4 w-4" />
    </button>
    <dialog ref={dialogRef} aria-labelledby={`${listId}-title`} aria-modal="true" onCancel={() => setOpen(false)} onClose={() => setOpen(false)}
      onKeyDown={event => {
        if (event.key !== "Tab") return;
        const controls = [...event.currentTarget.querySelectorAll<HTMLElement>("input:not(:disabled), button:not(:disabled), [tabindex='0']")];
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }}
      onClick={event => { if (event.target === event.currentTarget) { const rect = event.currentTarget.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) setOpen(false); } }}
      className="animate-popup fixed inset-x-0 bottom-auto top-[5vh] m-auto w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl border border-line bg-white p-0 text-ink shadow-2xl   sm:top-[5vh]">
      <div className="flex max-h-[85dvh] flex-col sm:max-h-[78dvh]">
        <h2 id={`${listId}-title`} className="sr-only">Search hotel</h2>
        <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-4 sm:px-6">
          <Search className="h-5 w-5 shrink-0 text-slate-400" />
          <input ref={inputRef} value={query} maxLength={100} type="text" role="combobox" aria-label="Search bookings, guests, invoices, rooms or pages" aria-autocomplete="list" aria-expanded={open} aria-controls={listId} aria-activedescendant={activeId} autoComplete="off" spellCheck={false}
            placeholder="Search bookings, guests, invoices, rooms or pages…" onChange={event => { setQuery(event.target.value); setRecords([]); setActiveKey(""); }}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) return;
              if ((event.key === "ArrowDown" || event.key === "ArrowUp") && items.length) {
                event.preventDefault(); setActiveKey(itemKey(items[(activeIndex + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]));
              } else if (event.key === "Enter" && active) { event.preventDefault(); choose(active); }
            }} className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-slate-400" />
          <button type="button" aria-label="Close search" onClick={() => setOpen(false)} className="rounded-lg border border-line px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-50">ESC</button>
        </div>
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-slate-50 px-4 py-2.5 text-xs text-slate-500 sm:px-6">
          <span className="truncate">Search in <span className="font-semibold text-slate-700">{hotelName}</span></span>
          {!term && recent.length > 0 && <button type="button" onClick={() => { setRecent([]); try { window.sessionStorage.removeItem(historyKey); } catch {} }} className="shrink-0 hover:text-slate-900">Clear recent</button>}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-3 sm:px-3">
          {error && <div role="alert" className="mx-2 mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error} {!denied && <button type="button" onClick={() => setAttempt(value => value + 1)} className="ml-2 font-semibold underline">Retry</button>}</div>}
          <div id={listId} role="listbox" aria-label="Hotel search results" aria-busy={loading}>
            {groups.map(group => <div key={group.key} role="group" aria-labelledby={`${listId}-${group.key}`} className="mb-3 last:mb-0">
              <h3 id={`${listId}-${group.key}`} className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{group.label}</h3>
              {group.items.map(item => {
                const index = items.indexOf(item);
                const selected = index === activeIndex;
                const Icon = itemIcon(item);
                return <div key={itemKey(item)} id={`${listId}-option-${index}`} role="option" aria-selected={selected} onMouseEnter={() => setActiveKey(itemKey(item))} onMouseDown={event => event.preventDefault()} onClick={() => choose(item)}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 transition-colors ${selected ? "property-accent-soft property-accent-soft-border" : "border-transparent hover:bg-slate-50"}`}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-50 text-slate-600"><Icon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{item.title}</span><span className="block truncate text-xs text-slate-500">{item.description}</span>{item.meta && <span className="mt-0.5 block truncate text-xs text-slate-500">{item.meta}</span>}</span>
                  {item.badge && <span className="hidden shrink-0 rounded-full border border-line bg-white px-2 py-1 text-[10px] font-medium text-slate-600 sm:inline">{item.badge}</span>}
                  <ArrowRight className={`h-4 w-4 shrink-0 transition-colors ${selected ? "text-slate-900" : "text-slate-400"}`} />
                </div>;
              })}
            </div>)}
          </div>
          {loading && <p role="status" className="flex items-center justify-center gap-2 px-4 py-5 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Searching hotel records…</p>}
          {!loading && !error && term.length >= 2 && !items.length && <p role="status" className="px-4 py-10 text-center text-sm text-slate-500">No results for “{term}”. Try a guest name, booking number, invoice number or room.</p>}
          {term.length === 1 && <p className="px-3 py-3 text-xs text-slate-500">Type at least 2 characters to search hotel records.</p>}
        </div>
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line bg-slate-50 px-4 py-3 text-[11px] text-slate-500 sm:px-6"><span>↑ ↓ to navigate · Enter to open</span><span className="hidden sm:inline">Ctrl / ⌘ K · /</span></div>
      </div>
    </dialog>
  </>;
}
