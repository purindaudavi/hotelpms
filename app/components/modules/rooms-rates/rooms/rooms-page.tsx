"use client";

import type { Dispatch, SetStateAction } from "react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Edit3, Grid3X3, ImageIcon, List, Plus, RotateCw, Trash2, X } from "lucide-react";
import { usePropertyAccess } from "@/app/components/property-access-gate";
import type { Reservation, Room } from "@/app/data/pms-data";
import { createUuid } from "@/app/lib/record-ids";
import { ViewModeSwitch } from "@/app/components/view-mode-switch";
import {
  addPhysicalRoom,
  assignPhysicalRoom,
  createRoomType,
  deletePhysicalRoom,
  deleteRoomTypeImage,
  getRoomCatalog,
  getRoomsApiErrorMessage,
  setRoomTypeActive,
  updatePhysicalRoom,
  updateRoomType,
  uploadRoomTypeImage
} from "@/app/lib/rooms-api";
import { amenityGroups, roomTypeImageGradients } from "../constants";
import type { RoomTypeImage, RoomTypeRecord, RoomsRatesModuleProps } from "../types";
import { roomTypeSearch } from "../utils";
import {
  Drawer,
  Field,
  Panel,
  RoomsRatesFrame,
  SearchInput,
  SegmentedTabs,
  SelectInput,
  TextInput,
  ToolbarButton
} from "../components/rooms-rates-ui";

type RoomsPageProps = RoomsRatesModuleProps & {
  roomTypes: RoomTypeRecord[];
  setRoomTypes: Dispatch<SetStateAction<RoomTypeRecord[]>>;
};

type RoomDrawerTab = "details" | "amenities" | "images" | "rooms";
type PhysicalRoomDraft = Pick<Room, "code" | "type" | "floor" | "status">;

const operationalStatuses: Array<Room["status"]> = ["Available", "Out of Order", "Maintenance"];
const MAX_ROOM_TYPE_IMAGES = 8;
const MAX_IMAGE_BYTES = 5_000_000;

export function RoomsPage({ propertyId, roomTypes, setRoomTypes, reservations, roomList, setRoomList, setToast }: RoomsPageProps) {
  const { role } = usePropertyAccess();
  const canManageRooms = role === "owner" || role === "administrator";
  const searchQuery = useSearchParams().get("query");
  const [unassignedRooms, setUnassignedRooms] = useState<Room[]>([]);
  const allRooms = [...roomList, ...unassignedRooms];
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [roomListOpen, setRoomListOpen] = useState(false);
  const [editingRoomType, setEditingRoomType] = useState<RoomTypeRecord | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (canManageRooms && searchQuery !== null) setSearch(searchQuery);
  }, [canManageRooms, searchQuery]);

  const configuredRoomTypes = useMemo(() => synchronizeRoomTypeRooms(roomTypes, roomList), [roomList, roomTypes]);
  const filtered = useMemo(
    () => configuredRoomTypes.filter((type) => type.active && roomTypeSearch(type, search)),
    [configuredRoomTypes, search]
  );

  async function refreshCatalog(showToast = false) {
    const catalog = await getRoomCatalog(propertyId);
    setRoomTypes(catalog.roomTypes);
    setRoomList(catalog.rooms);
    setUnassignedRooms(catalog.unassignedRooms);
    if (showToast) setToast("Rooms refreshed from Cloud");
    return catalog;
  }

  async function handleRefresh() {
    setSyncing(true);
    try {
      await refreshCatalog(true);
    } catch (error) {
      setToast(getRoomsApiErrorMessage(error));
    } finally {
      setSyncing(false);
    }
  }

  async function saveRoomType(roomType: RoomTypeRecord) {
    const name = roomType.name.trim();
    if (!name) return "Room type name is required.";

    const existing = roomTypes.find((item) => item.id === roomType.id);
    if (roomTypes.some((item) => item.id !== roomType.id && item.name.toLowerCase() === name.toLowerCase())) {
      return "A room type with this name already exists.";
    }

    const requestedCodes = Array.from(new Set(roomType.rooms.map((code) => code.trim()).filter(Boolean)));
    const currentRooms = existing ? roomList.filter((room) => room.type === existing.name) : [];
    const conflict = requestedCodes.find((code) => {
      const configured = roomList.find((room) => room.code.toLowerCase() === code.toLowerCase());
      return configured && configured.type !== existing?.name;
    });
    if (conflict) return `Room ${conflict} already belongs to another room type.`;

    const removedRooms = currentRooms.filter((room) => !requestedCodes.includes(room.code));
    if (removedRooms.length && !canManageRooms) return "Only Owner/Admin can unassign rooms.";
    const protectedRoom = removedRooms.find((room) => room.status === "Occupied");
    if (protectedRoom) return `Room ${protectedRoom.code} is occupied. Check out or move the guest before unassigning it.`;

    setSyncing(true);
    try {
      let roomTypeId: string;
      if (existing) {
        await updateRoomType(propertyId, { ...roomType, name, rooms: requestedCodes }, canManageRooms);
        roomTypeId = existing.id;

        const retainedImageIds = new Set(roomType.images.map((image) => image.id));
        for (const image of existing.images) {
          if (!retainedImageIds.has(image.id)) {
            await deleteRoomTypeImage(propertyId, roomTypeId, image.id);
          }
        }
      } else {
        const created = await createRoomType(propertyId, {
          ...roomType,
          name,
          rooms: requestedCodes,
          images: []
        });
        roomTypeId = created._id;
      }

      const existingImageIds = new Set(existing?.images.map((image) => image.id) ?? []);
      for (const image of roomType.images) {
        if (!existingImageIds.has(image.id) && image.dataUrl.startsWith("data:")) {
          await uploadRoomTypeImage(propertyId, roomTypeId, image);
        }
      }

      await refreshCatalog();
      setAddOpen(false);
      setEditingRoomType(null);
      setToast(`${name} saved to Cloud`);
      return "";
    } catch (error) {
      return getRoomsApiErrorMessage(error);
    } finally {
      setSyncing(false);
    }
  }

  async function savePhysicalRoom(draft: PhysicalRoomDraft, roomId?: string) {
    const code = draft.code.trim();
    if (!code) return "Room number is required.";
    if (draft.type && !configuredRoomTypes.some((type) => type.name === draft.type && type.active)) return "Select an active room type.";

    const existing = roomId ? allRooms.find((room) => room.id === roomId) : undefined;
    if (allRooms.some((room) => room.id !== roomId && room.code.toLowerCase() === code.toLowerCase())) {
      return `Room number ${code} already exists.`;
    }
    if (existing?.status === "Occupied" && (draft.type !== existing.type || draft.status !== "Occupied")) {
      return `Room ${existing.code} is occupied. Check out the guest before changing its type or status.`;
    }

    const targetType = configuredRoomTypes.find((type) => type.name === draft.type);
    const currentType = existing
      ? configuredRoomTypes.find((type) => type.name === existing.type)
      : undefined;
    if (!existing && !targetType) return "Select an active room type.";
    if (existing && !canManageRooms && currentType?.id !== targetType?.id) return "Only Owner/Admin can change a room type.";

    setSyncing(true);
    try {
      if (!existing) {
        await addPhysicalRoom(propertyId, targetType!.id, {
          ...draft,
          code,
          housekeeping: "Clean"
        });
      } else if (targetType && currentType?.id === targetType.id) {
        await updatePhysicalRoom(propertyId, targetType.id, existing.id, {
          ...draft,
          code,
          housekeeping: existing.housekeeping
        });
      } else {
        await assignPhysicalRoom(propertyId, existing.id, targetType?.id ?? null, {
          ...draft,
          code,
          housekeeping: existing.housekeeping
        }, existing.roomTypeId ?? null);
      }

      await refreshCatalog();
      setToast(`Room ${code} ${existing ? "updated" : "added"} in Cloud`);
      return "";
    } catch (error) {
      return getRoomsApiErrorMessage(error);
    } finally {
      setSyncing(false);
    }
  }

  async function removePhysicalRoom(room: Room) {
    if (!canManageRooms) { setToast("Only Owner/Admin can delete rooms."); return; }
    if (room.status === "Occupied") {
      setToast(`Room ${room.code} is occupied and cannot be removed`);
      return;
    }
    if (roomIsReferenced(room.code, reservations)) {
      setToast(`Room ${room.code} has reservation history and cannot be removed`);
      return;
    }
    if (!window.confirm(`Permanently delete physical room ${room.code}? To keep it, choose Edit and set Room Type to Unassigned instead.`)) return;
    const roomType = configuredRoomTypes.find((type) => type.name === room.type);
    setSyncing(true);
    try {
      await deletePhysicalRoom(propertyId, roomType?.id ?? "", room.id);
      await refreshCatalog();
      setToast(`Room ${room.code} removed from Cloud`);
    } catch (error) {
      setToast(getRoomsApiErrorMessage(error));
    } finally {
      setSyncing(false);
    }
  }

  async function disableRoomType(roomType: RoomTypeRecord) {
    if (roomList.some((room) => room.type === roomType.name)) {
      setToast("Reassign or remove this type's physical rooms before disabling it");
      return;
    }
    setSyncing(true);
    try {
      await setRoomTypeActive(propertyId, roomType.id, false);
      await refreshCatalog();
      setToast("Room type disabled in Cloud");
    } catch (error) {
      setToast(getRoomsApiErrorMessage(error));
    } finally {
      setSyncing(false);
    }
  }

  return (
    <RoomsRatesFrame>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Rooms & Room Types</h1>
          <p className="mt-1 text-sm text-slate-500">Room types hold shared details, amenities and images. Physical rooms hold operational status.</p>
        </div>
        <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>button]:flex-auto">
          <ToolbarButton disabled={syncing} icon={<RotateCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />} onClick={() => void handleRefresh()}>Refresh</ToolbarButton>
          <ToolbarButton disabled={syncing} tone="dark" onClick={() => { void refreshCatalog().then(() => setRoomListOpen(true)).catch(error => setToast(getRoomsApiErrorMessage(error))); }}>Physical Room List</ToolbarButton>
          <ToolbarButton tone="dark" icon={<Plus className="h-4 w-4" />} onClick={() => { void refreshCatalog().then(() => setAddOpen(true)).catch(error => setToast(getRoomsApiErrorMessage(error))); }}>Add Room Type</ToolbarButton>
        </div>
      </div>

      <SearchInput value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search room types, rooms or amenities..." />

      <Panel
        title="Room Types"
        subtitle={`${filtered.length} active room type${filtered.length === 1 ? "" : "s"}`}
        action={
          <ViewModeSwitch value={view} onChange={setView} options={[
            { value: "grid", label: "Grid view", icon: <Grid3X3 className="h-4 w-4" /> },
            { value: "list", label: "List view", icon: <List className="h-4 w-4" /> }
          ]} />
        }
      >
        {view === "grid" ? (
          <div className="grid pms-card-grid xl:grid-cols-3">
            {filtered.map((type) => (
              <RoomTypeCard key={type.id} roomType={type} onEdit={() => { void refreshCatalog().then(catalog => setEditingRoomType(catalog.roomTypes.find(item => item.id === type.id) ?? type)).catch(error => setToast(getRoomsApiErrorMessage(error))); }} onDisable={() => void disableRoomType(type)} />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="border-b border-line text-slate-500">
                <tr>
                  {["Room Type", "Physical Rooms", "Max Adults", "Max Children", "Default Room Rate", "Images", "Amenities", "Actions"].map((heading) => (
                    <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((type) => (
                  <tr key={type.id} className="border-b border-line">
                    <td className="px-4 py-3 font-semibold">{type.name}</td>
                    <td className="px-4 py-3">{type.rooms.length ? type.rooms.join(", ") : "None"}</td>
                    <td className="px-4 py-3">{type.maxAdults}</td>
                    <td className="px-4 py-3">{type.maxChildren}</td>
                    <td className="px-4 py-3">{type.baseRate.toLocaleString()}</td>
                    <td className="px-4 py-3">{type.images.length}</td>
                    <td className="px-4 py-3">{type.amenities.slice(0, 4).join(", ") || "None"}</td>
                    <td className="px-4 py-3"><ToolbarButton tone="dark" onClick={() => { void refreshCatalog().then(catalog => setEditingRoomType(catalog.roomTypes.find(item => item.id === type.id) ?? type)).catch(error => setToast(getRoomsApiErrorMessage(error))); }}>Edit</ToolbarButton></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!filtered.length ? <div className="py-12 text-center text-sm text-slate-500">No active room types match this search.</div> : null}
      </Panel>

      {roomListOpen ? (
        <RoomListDrawer
          roomList={allRooms}
          roomTypes={configuredRoomTypes}
          onClose={() => setRoomListOpen(false)}
          onSave={savePhysicalRoom}
          onRemove={removePhysicalRoom}
        />
      ) : null}

      {addOpen ? <RoomTypeDrawer unassignedRooms={unassignedRooms} mode="add" roomType={null} roomTypes={configuredRoomTypes} onClose={() => setAddOpen(false)} onSave={saveRoomType} /> : null}
      {editingRoomType ? <RoomTypeDrawer unassignedRooms={unassignedRooms} mode="edit" roomType={editingRoomType} roomTypes={configuredRoomTypes} onClose={() => setEditingRoomType(null)} onSave={saveRoomType} /> : null}
    </RoomsRatesFrame>
  );
}

function RoomTypeCard({ roomType, onEdit, onDisable }: { roomType: RoomTypeRecord; onEdit: () => void; onDisable: () => void }) {
  const cover = roomType.images[0]?.dataUrl;
  return (
    <section className="overflow-hidden rounded-lg border border-line bg-white shadow-sm">
      <div className="h-56 bg-cover bg-center" style={{ backgroundImage: cover ? `url("${cover}")` : roomType.imageGradient }}>
        {!cover ? <div className="flex h-full items-center justify-center bg-slate-950/10"><ImageIcon className="h-10 w-10 text-white/80" /></div> : null}
      </div>
      <div className="space-y-3 p-6">
        <h2 className="text-xl font-semibold">{roomType.name}</h2>
        <div className="space-y-1 text-sm text-slate-600">
          <p><span className="font-semibold">Physical rooms:</span> {roomType.rooms.length || 0}</p>
          <p><span className="font-semibold">Capacity:</span> {roomType.maxAdults} adults, {roomType.maxChildren} children</p>
          <p><span className="font-semibold">Rooms:</span> {roomType.rooms.join(", ") || "Not assigned"}</p>
          <p><span className="font-semibold">Shared images:</span> {roomType.images.length}</p>
          <p><span className="font-semibold">Amenities:</span> {roomType.amenities.join(", ") || "None"}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2">
          <ToolbarButton tone="dark" onClick={onEdit}>Edit Room Type</ToolbarButton>
          <ToolbarButton onClick={onDisable}>Disable</ToolbarButton>
        </div>
      </div>
    </section>
  );
}

function RoomListDrawer({
  roomList,
  roomTypes,
  onClose,
  onSave,
  onRemove
}: {
  roomList: Room[];
  roomTypes: RoomTypeRecord[];
  onClose: () => void;
  onSave: (draft: PhysicalRoomDraft, roomId?: string) => Promise<string>;
  onRemove: (room: Room) => Promise<void>;
}) {
  const { role } = usePropertyAccess();
  const canManageRooms = role === "owner" || role === "administrator";
  const activeRoomTypes = roomTypes.filter((type) => type.active);
  const emptyDraft = (): PhysicalRoomDraft => ({
    code: "",
    type: activeRoomTypes[0]?.name ?? "",
    floor: "Unassigned",
    status: "Available"
  });
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<PhysicalRoomDraft>(emptyDraft);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function startEdit(room: Room) {
    setAdding(false);
    setEditingRoomId(room.id);
    setDraft({ code: room.code, type: room.roomTypeId ? room.type : "", floor: room.floor, status: room.status });
    setError("");
  }

  function startAdd() {
    setEditingRoomId(null);
    setAdding(true);
    setDraft(emptyDraft());
    setError("");
  }

  async function save(roomId?: string) {
    setSaving(true);
    try {
      const message = await onSave(draft, roomId);
      if (message) { setError(message); return; }
      setAdding(false);
      setEditingRoomId(null);
      setError("");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer title="Physical Room List" subtitle="Configure room numbers and types. Occupancy and cleaning states are controlled by Front Desk and Housekeeping." onClose={onClose} width="max-w-6xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">{roomList.length} physical rooms configured · {roomList.filter(room => !room.roomTypeId).length} unassigned</p>
        <ToolbarButton tone="dark" icon={<Plus className="h-4 w-4" />} onClick={startAdd}>Add Physical Room</ToolbarButton>
      </div>
      <p className="mb-4 text-sm text-slate-500">Unassigned rooms stay here with their history, but cannot be booked until assigned to an active room type.</p>
      {error ? <div role="alert" className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[1050px] text-left text-sm">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-4 py-4 font-semibold">Room Number</th>
              <th className="px-4 py-4 font-semibold">Room Type</th>
              <th className="px-4 py-4 font-semibold">Floor</th>
              <th className="px-4 py-4 font-semibold">Operational Status</th>
              <th className="px-4 py-4 font-semibold">Housekeeping</th>
              <th className="px-4 py-4 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {adding ? (
              <tr className="border-t border-line bg-emerald-50/40">
                <td className="px-4 py-3"><TextInput autoFocus value={draft.code} onChange={(event) => setDraft((current) => ({ ...current, code: event.target.value }))} placeholder="e.g. 16" /></td>
                <td className="px-4 py-3"><RoomTypeSelect value={draft.type} roomTypes={activeRoomTypes} onChange={(type) => setDraft((current) => ({ ...current, type }))} /></td>
                <td className="px-4 py-3"><TextInput value={draft.floor} onChange={(event) => setDraft((current) => ({ ...current, floor: event.target.value }))} /></td>
                <td className="px-4 py-3"><OperationalStatusSelect value={draft.status} onChange={(status) => setDraft((current) => ({ ...current, status }))} /></td>
                <td className="px-4 py-3"><RoomStateBadge value="Clean" /></td>
                <td className="px-4 py-3"><div className="flex justify-end gap-2"><ToolbarButton disabled={saving} tone="dark" onClick={() => void save()}>{saving ? "Saving..." : "Save"}</ToolbarButton><ToolbarButton disabled={saving} onClick={() => setAdding(false)}>Cancel</ToolbarButton></div></td>
              </tr>
            ) : null}
            {sortRooms(roomList).map((room) => {
              const editing = editingRoomId === room.id;
              return (
                <tr key={room.id} className="border-t border-line">
                  <td className="px-4 py-4 text-base font-semibold">{room.code}</td>
                  <td className="px-4 py-4">
                    {editing ? <RoomTypeSelect includeUnassigned disabled={room.status === "Occupied" || !canManageRooms} value={draft.type} roomTypes={activeRoomTypes} onChange={(type) => setDraft((current) => ({ ...current, type }))} /> : !room.roomTypeId ? <span className="room-unassigned-pill inline-flex rounded-full px-3 py-1 text-xs font-semibold">Unassigned</span> : room.type}
                  </td>
                  <td className="px-4 py-4">{editing ? <TextInput value={draft.floor} onChange={(event) => setDraft((current) => ({ ...current, floor: event.target.value }))} /> : room.floor}</td>
                  <td className="px-4 py-4">{editing ? <OperationalStatusSelect disabled={room.status === "Occupied"} value={draft.status} includeOccupied={room.status === "Occupied"} onChange={(status) => setDraft((current) => ({ ...current, status }))} /> : <RoomStateBadge value={room.status} />}</td>
                  <td className="px-4 py-4"><RoomStateBadge value={room.housekeeping} /></td>
                  <td className="px-4 py-4">
                    <div className="flex justify-end gap-2">
                      {editing ? (
                        <><ToolbarButton disabled={saving} tone="dark" onClick={() => void save(room.id)}>{saving ? "Saving..." : "Save"}</ToolbarButton><ToolbarButton disabled={saving} onClick={() => setEditingRoomId(null)}>Cancel</ToolbarButton></>
                      ) : (
                        <><ToolbarButton icon={<Edit3 className="h-4 w-4" />} tone="muted" onClick={() => startEdit(room)}>Edit</ToolbarButton>{canManageRooms ? <ToolbarButton icon={<Trash2 className="h-4 w-4" />} tone="danger" disabled={room.status === "Occupied" || saving} onClick={() => void onRemove(room)}>Delete</ToolbarButton> : null}</>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Drawer>
  );
}

function RoomTypeSelect({ value, roomTypes, onChange, disabled = false, includeUnassigned = false }: { value: string; roomTypes: RoomTypeRecord[]; onChange: (value: string) => void; disabled?: boolean; includeUnassigned?: boolean }) {
  return <SelectInput disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>{includeUnassigned ? <option value="">Unassigned</option> : null}{roomTypes.map((type) => <option key={type.id}>{type.name}</option>)}</SelectInput>;
}

function OperationalStatusSelect({ value, onChange, disabled = false, includeOccupied = false }: { value: Room["status"]; onChange: (value: Room["status"]) => void; disabled?: boolean; includeOccupied?: boolean }) {
  const options = includeOccupied ? ["Occupied" as const, ...operationalStatuses] : operationalStatuses;
  return <SelectInput disabled={disabled} value={value} onChange={(event) => onChange(event.target.value as Room["status"])}>{options.map((status) => <option key={status}>{status}</option>)}</SelectInput>;
}

function RoomStateBadge({ value }: { value: Room["status"] | Room["housekeeping"] }) {
  const tone = value === "Clean" || value === "Available"
    ? "bg-emerald-100 text-emerald-700"
    : value === "Dirty"
      ? "bg-rose-100 text-rose-700"
      : value === "WIP"
        ? "bg-blue-100 text-blue-700"
        : "bg-amber-100 text-amber-700";
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${tone}`}>{value}</span>;
}

function RoomTypeDrawer({
  unassignedRooms,
  mode,
  roomType,
  roomTypes,
  onClose,
  onSave
}: {
  unassignedRooms: Room[];
  mode: "add" | "edit";
  roomType: RoomTypeRecord | null;
  roomTypes: RoomTypeRecord[];
  onClose: () => void;
  onSave: (roomType: RoomTypeRecord) => Promise<string>;
}) {
  const { role } = usePropertyAccess();
  const canRename = role === "owner" || role === "administrator";
  const [tab, setTab] = useState<RoomDrawerTab>("details");
  const [form, setForm] = useState<RoomTypeRecord>(() => roomType ? { ...roomType, images: roomType.images ?? [] } : {
    id: `room-type-${Date.now()}`,
    name: "",
    rooms: [],
    maxAdults: 2,
    maxChildren: 0,
    includedAdults: 2,
    includedChildren: 0,
    extraAdultRate: 0,
    extraChildRate: 0,
    amenities: ["Air Conditioner", "Fan"],
    description: "",
    baseRate: 6500,
    imageGradient: roomTypeImageGradients[0],
    images: [],
    active: true
  });
  const [newRoom, setNewRoom] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function update<K extends keyof RoomTypeRecord>(key: K, value: RoomTypeRecord[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function cloneExisting(existingName: string) {
    const existing = roomTypes.find((type) => type.name === existingName);
    if (!existing) return;
    setForm({
      ...existing,
      id: `room-type-${Date.now()}`,
      name: `${existing.name} Copy`,
      rooms: [],
      images: [],
      active: true
    });
  }

  function toggleAmenity(amenity: string) {
    update("amenities", form.amenities.includes(amenity) ? form.amenities.filter((item) => item !== amenity) : [...form.amenities, amenity]);
  }

  function addRoomNumber() {
    const value = newRoom.trim();
    if (!value) return;
    if (form.rooms.some((room) => room.toLowerCase() === value.toLowerCase())) { setError(`Room ${value} is already in this type.`); return; }
    update("rooms", [...form.rooms, value].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })));
    setNewRoom("");
    setError("");
  }

  async function addImages(files: FileList | null) {
    if (!files?.length) return;
    const remaining = MAX_ROOM_TYPE_IMAGES - form.images.length;
    if (remaining <= 0) { setError(`A room type can have up to ${MAX_ROOM_TYPE_IMAGES} shared images.`); return; }
    const selected = Array.from(files).slice(0, remaining);
    const tooLarge = selected.find((file) => file.size > MAX_IMAGE_BYTES);
    if (tooLarge) { setError(`${tooLarge.name} is too large. Use images smaller than 5 MB.`); return; }
    try {
      const images = await Promise.all(selected.map(async (file): Promise<RoomTypeImage> => ({
        id: createUuid(),
        name: file.name,
        dataUrl: await readFileAsDataUrl(file)
      })));
      update("images", [...form.images, ...images]);
      setError("");
    } catch {
      setError("One or more images could not be read.");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) { setError("Room type name is required."); setTab("details"); return; }
    if (form.maxAdults < 1) { setError("Adult capacity must be at least one."); setTab("details"); return; }
    if (form.maxChildren < 0) { setError("Child capacity cannot be negative."); setTab("details"); return; }
    if (form.includedAdults < 1 || form.includedAdults > form.maxAdults) { setError("Adults included in the default room rate must be between 1 and the maximum adults."); setTab("details"); return; }
    if (form.includedChildren < 0 || form.includedChildren > form.maxChildren) { setError("Children included in the default room rate cannot exceed the maximum children."); setTab("details"); return; }
    if (form.extraAdultRate < 0 || form.extraChildRate < 0) { setError("Extra guest prices cannot be negative."); setTab("details"); return; }
    setSaving(true);
    try {
      const message = await onSave({ ...form, name: form.name.trim(), imageGradient: form.imageGradient || roomTypeImageGradients[0] });
      if (message) setError(message);
    } finally {
      setSaving(false);
    }
  }

  const tabs = [
    { label: "Details", value: "details" as const },
    { label: "Amenities", value: "amenities" as const },
    { label: "Shared Images", value: "images" as const },
    { label: "Physical Rooms", value: "rooms" as const }
  ];

  return (
    <Drawer title={mode === "add" ? "Add Room Type" : "Edit Room Type"} subtitle="Details, amenities and images apply to every physical room assigned to this type." onClose={onClose} width="max-w-4xl">
      <form onSubmit={submit} className="space-y-6">
        <SegmentedTabs tabs={tabs} value={tab} onChange={setTab} className="w-full" />
        {error ? <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}

        {tab === "details" ? (
          <div className="space-y-4">
            {mode === "add" ? <Field label="Copy Existing Room Type"><SelectInput defaultValue="" onChange={(event) => cloneExisting(event.target.value)}><option value="">Start from blank</option>{roomTypes.map((type) => <option key={type.id}>{type.name}</option>)}</SelectInput></Field> : null}
            <Field label="Room Type Name">
              <TextInput disabled={saving || (mode === "edit" && !canRename)} value={form.name} onChange={(event) => update("name", event.target.value)} />
            </Field>
            {mode === "edit" ? <p className="text-xs text-slate-500">{canRename ? "Renaming keeps the same rooms, prices and booking links. Previously issued invoices keep their original descriptions." : "Only the property Owner or Administrator can rename this room type."}</p> : null}
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Maximum Adults"><TextInput type="number" min={1} value={form.maxAdults} onChange={(event) => update("maxAdults", Number(event.target.value))} /></Field>
              <Field label="Maximum Children"><TextInput type="number" min={0} value={form.maxChildren} onChange={(event) => update("maxChildren", Number(event.target.value))} /></Field>
              <Field label="Default Room Rate"><TextInput type="number" min={0} value={form.baseRate} onChange={(event) => update("baseRate", Number(event.target.value))} /></Field>
              <Field label="Adults Included in Default Rate"><TextInput type="number" min={1} max={form.maxAdults} value={form.includedAdults} onChange={(event) => update("includedAdults", Number(event.target.value))} /></Field>
              <Field label="Children Included in Default Rate"><TextInput type="number" min={0} max={form.maxChildren} value={form.includedChildren} onChange={(event) => update("includedChildren", Number(event.target.value))} /></Field>
              <div />
              <Field label="Extra Adult / Night"><TextInput type="number" min={0} value={form.extraAdultRate} onChange={(event) => update("extraAdultRate", Number(event.target.value))} /></Field>
              <Field label="Extra Child / Night"><TextInput type="number" min={0} value={form.extraChildRate} onChange={(event) => update("extraChildRate", Number(event.target.value))} /></Field>
            </div>
            <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
              <p><b>Default Room Rate:</b> the room type&apos;s starting or fallback nightly price. A reservation with a selected rate plan uses that plan&apos;s room-type price instead.</p>
              <p className="mt-1"><b>Included guests:</b> the adults and children covered by the starting price. Guests above those counts add the configured extra-guest price per night, up to the maximum capacity.</p>
            </div>
            <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Description</span><textarea value={form.description} onChange={(event) => update("description", event.target.value)} className="min-h-28 w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-slate-500" /></label>
          </div>
        ) : null}

        {tab === "amenities" ? (
          <div className="space-y-6">
            {amenityGroups.map((group) => (
              <section key={group.title}>
                <h3 className="mb-3 text-lg font-semibold">{group.title}</h3>
                <div className="grid gap-3 md:grid-cols-3">
                  {group.items.map((amenity) => {
                    const selected = form.amenities.includes(amenity);
                    return <button key={amenity} type="button" onClick={() => toggleAmenity(amenity)} className={`flex items-center gap-3 rounded-md border px-4 py-3 text-left text-sm font-semibold ${selected ? "border-emerald-400 bg-emerald-50 text-emerald-700" : "border-line bg-white text-slate-700"}`}><span className={`grid h-5 w-5 place-items-center rounded border ${selected ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300"}`}>{selected ? <Check className="h-3.5 w-3.5" /> : ""}</span>{amenity}</button>;
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : null}

        {tab === "images" ? (
          <div className="space-y-4">
            <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">These images belong to the room type and are reused by every physical room in it. Maximum {MAX_ROOM_TYPE_IMAGES} images, 5 MB each.</div>
            <Field label="Add shared room-type images"><TextInput type="file" multiple accept="image/*" onChange={(event) => void addImages(event.target.files)} /></Field>
            <div className="grid gap-3 md:grid-cols-2">
              {form.images.map((image, index) => (
                <figure key={image.id} className="relative overflow-hidden rounded-lg border border-line bg-slate-50">
                  <img src={image.dataUrl} alt={`${form.name || "Room type"} image ${index + 1}`} className="h-48 w-full object-cover" />
                  <figcaption className="truncate px-3 py-2 text-xs text-slate-600">{image.name}</figcaption>
                  <button type="button" aria-label={`Remove ${image.name}`} onClick={() => update("images", form.images.filter((item) => item.id !== image.id))} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white text-rose-600 shadow"><X className="h-4 w-4" /></button>
                </figure>
              ))}
            </div>
            {!form.images.length ? <div className="rounded-lg border border-dashed border-line p-10 text-center text-sm text-slate-500">No shared images uploaded. The room-type placeholder will be used.</div> : null}
          </div>
        ) : null}

        {tab === "rooms" ? (
          <div className="space-y-4">
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">× unassigns a saved room when you save. It stays in Physical Room List with its details and history. Unassigned rooms cannot be booked. New room numbers start as Available and Clean.</div>
            <div className="grid gap-3 md:grid-cols-[1fr_auto]"><TextInput disabled={!canRename || saving} value={newRoom} onChange={(event) => setNewRoom(event.target.value)} placeholder="Room number, e.g. 16" /><ToolbarButton type="button" tone="dark" disabled={!canRename || saving} onClick={addRoomNumber}>Add room</ToolbarButton></div>
            <div className="flex flex-wrap gap-2">
              {form.rooms.map((room) => <button key={room} type="button" aria-label={`Unassign room ${room}`} disabled={!canRename || saving} title="Unassign on save; keep in Physical Room List" onClick={() => update("rooms", form.rooms.filter((item) => item !== room))} className="rounded-control border border-line bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50">{room} ×</button>)}
            </div>
            {canRename && unassignedRooms.some(room => !form.rooms.includes(room.code)) ? <Field label="Assign an existing unassigned room"><SelectInput disabled={saving} value="" onChange={event => { if (event.target.value) update("rooms", [...form.rooms, event.target.value]); }}><option value="">Choose a room to assign on save</option>{unassignedRooms.filter(room => !form.rooms.includes(room.code)).map(room => <option key={room.id} value={room.code}>{room.code} · {room.floor} · {room.housekeeping}</option>)}</SelectInput></Field> : null}
            {!canRename ? <p className="text-sm text-slate-500">Only Owner/Admin can assign or unassign rooms.</p> : null}
            {!form.rooms.length ? <p className="text-sm text-slate-500">No physical rooms assigned yet. You may save the type first and add rooms later.</p> : null}
          </div>
        ) : null}

        <div className="flex justify-end gap-3 border-t border-line pt-5"><ToolbarButton disabled={saving} type="button" onClick={onClose}>Cancel</ToolbarButton><ToolbarButton disabled={saving} type="submit" tone="dark">{saving ? "Saving..." : "Save Room Type"}</ToolbarButton></div>
      </form>
    </Drawer>
  );
}

function synchronizeRoomTypeRooms(roomTypes: RoomTypeRecord[], roomList: Room[]) {
  return roomTypes.map((type) => ({
    ...type,
    images: type.images ?? [],
    rooms: roomList.filter((room) => room.type === type.name).map((room) => room.code).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  }));
}

function roomIsReferenced(roomCode: string, reservations: Reservation[]) {
  return reservations.some((reservation) =>
    reservation.room === roomCode || reservation.reservationRooms?.some((room) => room.roomNumber === roomCode)
  );
}

function sortRooms(rooms: Room[]) {
  return [...rooms].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Image could not be read"));
    reader.onerror = () => reject(reader.error ?? new Error("Image could not be read"));
    reader.readAsDataURL(file);
  });
}
