"use client";

import type { Dispatch, SetStateAction } from "react";
import { useMemo, useState } from "react";
import { Filter, Plus, RefreshCw } from "lucide-react";
import { currencyOptions } from "../constants";
import { createRatePlanRecord, getRatePlans, getRatesApiErrorMessage, updateRatePlanRecord } from "@/app/lib/rates-api";
import type { RatePlan, RoomTypeRecord, RoomsRatesModuleProps } from "../types";
import { ratePlanSearch } from "../utils";
import { RatePlanDrawer } from "../components/rate-plan-drawer";
import { RatePlanCard } from "../components/rate-plan-card";
import { Field, Panel, RoomsRatesFrame, SearchInput, SelectInput, ToolbarButton } from "../components/rooms-rates-ui";

type RatesPageProps = RoomsRatesModuleProps & {
  roomTypes: RoomTypeRecord[];
  ratePlans: RatePlan[];
  setRatePlans: Dispatch<SetStateAction<RatePlan[]>>;
  loading: boolean;
  error: string;
  refreshRatePlans: () => Promise<void>;
};

export function RatesPage({ propertyId, roomTypes, ratePlans, setRatePlans, loading, error, refreshRatePlans, setToast }: RatesPageProps) {
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [currency, setCurrency] = useState("All Currencies");
  const [rateCode, setRateCode] = useState("All Rate Codes");
  const [status, setStatus] = useState("All Statuses");
  const [editingRate, setEditingRate] = useState<RatePlan | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [togglingId, setTogglingId] = useState("");
  const activeRoomTypes = roomTypes.filter((type) => type.active);
  const rateCodes = useMemo(() => ["All Rate Codes", ...Array.from(new Set(ratePlans.map((plan) => plan.code))).sort()], [ratePlans]);

  const filteredPlans = useMemo(
    () => ratePlans.filter((plan) => {
      if (!ratePlanSearch(plan, search)) return false;
      if (currency !== "All Currencies" && plan.currency !== currency) return false;
      if (rateCode !== "All Rate Codes" && plan.code !== rateCode) return false;
      if (status === "Active" && !plan.active) return false;
      if (status === "Disabled" && plan.active) return false;
      return true;
    }),
    [currency, rateCode, ratePlans, search, status]
  );

  async function saveRate(plan: RatePlan) {
    try {
      const original = ratePlans.find((item) => item.id === plan.id);
      let saved: RatePlan;
      if (!original) {
        saved = await createRatePlanRecord(propertyId, plan);
      } else if (original.locked && !plan.locked) {
        await updateRatePlanRecord(propertyId, plan.id, { locked: false });
        saved = await updateRatePlanRecord(propertyId, plan.id, plan);
      } else {
        saved = await updateRatePlanRecord(propertyId, plan.id, plan);
      }
      setRatePlans((current) => current.some((item) => item.id === saved.id)
        ? current.map((item) => (item.id === saved.id ? saved : item))
        : [saved, ...current]);
      setEditingRate(null);
      setCreateOpen(false);
      setToast(`${saved.name} saved in Cloud and available to Reservations`);
    } catch (saveError) {
      throw new Error(getRatesApiErrorMessage(saveError));
    }
  }

  async function saveRoomPrice(plan: RatePlan, roomTypeId: string, amount: number) {
    try {
      // Merge the single-room edit into the latest saved plan, preserving other room prices.
      const latest = (await getRatePlans(propertyId)).find((item) => item.id === plan.id);
      if (!latest) throw new Error("This plan is no longer available. Refresh Rates.");
      if (latest.locked) throw new Error("This plan is locked. Unlock it in Edit plan & policies first.");
      if (latest.roomTypeRates[roomTypeId] !== plan.roomTypeRates[roomTypeId]) {
        throw new Error("This room price changed in another session. Refresh Rates before editing it again.");
      }
      const saved = await updateRatePlanRecord(propertyId, plan.id, {
        roomTypeRates: { ...latest.roomTypeRates, [roomTypeId]: amount }
      });
      setRatePlans((current) => current.map((item) => item.id === saved.id ? saved : item));
      setToast("Room price saved. Other room prices and booking terms are unchanged.");
    } catch (failure) {
      const message = failure instanceof Error && failure.name !== "AxiosError" ? failure.message : getRatesApiErrorMessage(failure);
      throw new Error(message);
    }
  }

  async function toggleRateStatus(plan: RatePlan) {
    setTogglingId(plan.id);
    try {
      const saved = await updateRatePlanRecord(propertyId, plan.id, { active: !plan.active });
      setRatePlans((current) => current.map((item) => item.id === saved.id ? saved : item));
      setToast(`${saved.name} ${saved.active ? "enabled" : "disabled"}`);
    } catch (toggleError) {
      setToast(getRatesApiErrorMessage(toggleError));
    } finally {
      setTogglingId("");
    }
  }

  return (
    <RoomsRatesFrame>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Rates</h1>
          <p className="mt-1 text-sm text-slate-500">Each plan holds shared booking terms and a separate nightly price for each room type.</p>
        </div>
        <div className="flex gap-2">
          <ToolbarButton icon={<RefreshCw className="h-4 w-4" />} onClick={() => void refreshRatePlans()} disabled={loading}>Refresh</ToolbarButton>
          <ToolbarButton tone="dark" icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)} disabled={loading}>Add Rate Plan</ToolbarButton>
        </div>
      </div>

      {error ? <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}
      {loading ? <div className="rounded-md border border-line bg-white px-4 py-3 text-sm text-slate-500">Loading rate plans from Cloud...</div> : null}

      <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
        <SearchInput value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search plan, code, meal plan or currency..." />
        <ToolbarButton icon={<Filter className="h-4 w-4" />} onClick={() => setFiltersOpen((current) => !current)}>Filter</ToolbarButton>
      </div>

      {filtersOpen ? (
        <Panel><div className="grid gap-4 md:grid-cols-3">
          <Field label="Currency"><SelectInput value={currency} onChange={(event) => setCurrency(event.target.value)}>{currencyOptions.map((item) => <option key={item}>{item}</option>)}</SelectInput></Field>
          <Field label="Rate Code"><SelectInput value={rateCode} onChange={(event) => setRateCode(event.target.value)}>{rateCodes.map((item) => <option key={item}>{item}</option>)}</SelectInput></Field>
          <Field label="Status"><SelectInput value={status} onChange={(event) => setStatus(event.target.value)}><option>All Statuses</option><option>Active</option><option>Disabled</option></SelectInput></Field>
        </div></Panel>
      ) : null}

      <section aria-label="Rate plans" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Rate plans</h2>
          <p className="text-sm text-slate-500">{filteredPlans.length} {filteredPlans.length === 1 ? "rate plan" : "rate plans"} · {activeRoomTypes.length} active room {activeRoomTypes.length === 1 ? "type" : "types"}{filteredPlans.length !== ratePlans.length ? " · filtered results" : ""}</p>
        </div>
        <p className="text-sm text-slate-500">Use a price pencil to change one room. Edit the plan to change shared terms.</p>
        <div className={`grid pms-card-grid items-start ${filteredPlans.length > 1 ? "xl:grid-cols-2" : ""}`}>
          {filteredPlans.map((plan) => (
            <RatePlanCard key={plan.id} plan={plan} roomTypes={activeRoomTypes} busy={loading || Boolean(togglingId)}
              onEdit={() => setEditingRate(plan)} onToggle={() => void toggleRateStatus(plan)}
              onSavePrice={(roomTypeId, amount) => saveRoomPrice(plan, roomTypeId, amount)} />
          ))}
        </div>
        {!loading && !filteredPlans.length ? <Panel><div className="py-6 text-center"><p className="font-semibold">{ratePlans.length ? "No plans match your search" : "No rate plans yet"}</p><p className="mt-2 text-sm text-slate-500">{ratePlans.length ? "Try another search or change the filters." : "Add a plan, then set a nightly price for each room type."}</p></div></Panel> : null}
        {!activeRoomTypes.length && !loading ? <p className="text-sm text-rose-600">Create an active room type before configuring prices.</p> : null}
      </section>

      {createOpen ? <RatePlanDrawer mode="create" propertyId={propertyId} ratePlan={null} ratePlans={ratePlans} roomTypes={roomTypes} onClose={() => setCreateOpen(false)} onSave={saveRate} /> : null}
      {editingRate ? <RatePlanDrawer mode="edit" propertyId={propertyId} ratePlan={editingRate} ratePlans={ratePlans} roomTypes={roomTypes} onClose={() => setEditingRate(null)} onSave={saveRate} /> : null}
    </RoomsRatesFrame>
  );
}
