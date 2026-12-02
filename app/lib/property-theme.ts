import type { RoomIndicatorStatus, ThemeSettings } from "@/app/components/modules/settings/property/property-types";
import type { ReservationStatus } from "@/app/data/pms-data";

export const DEFAULT_PROPERTY_THEME: ThemeSettings = {
  mode: "light",
  autoDetect: false,
  accent: "#3b82f6",
  roomStatusColors: {
    available: "#22c55e",
    dirty: "#ef4444",
    occupied: "#facc15",
    in_progress: "#3b82f6",
    maintenance: "#f97316",
    out_of_order: "#64748b"
  },
  statusColors: {
    "Confirmed Reservation": "#10b981",
    Tentative: "#f59e0b",
    "Checked-out": "#ef4444",
    "Checked-in": "#06b6d4",
    Cancelled: "#6b7280",
    "No Show": "#78716c",
    "No-Show (Surcharge)": "#57534e",
    Block: "#a855f7",
    "OUT OF ORDER": "#1f2937",
    InvalidCC: "#be185d"
  }
};

export const roomStatusOptions: { key: RoomIndicatorStatus; label: string; description: string }[] = [
  { key: "available", label: "Clean / Available", description: "Vacant rooms that are clean or inspected" },
  { key: "dirty", label: "Dirty", description: "Vacant rooms waiting to be cleaned" },
  { key: "occupied", label: "Occupied", description: "Rooms currently occupied by guests" },
  { key: "in_progress", label: "Cleaning", description: "Rooms where cleaning is in progress" },
  { key: "maintenance", label: "Maintenance", description: "Rooms unavailable for maintenance" },
  { key: "out_of_order", label: "Out of Order", description: "Rooms taken out of service" }
];

export function roomStatusColor(status: RoomIndicatorStatus) {
  return `var(--room-status-${status.replaceAll("_", "-")}, ${DEFAULT_PROPERTY_THEME.roomStatusColors[status]})`;
}

export const reservationStatusCssVariables: Record<string, string> = {
  "Confirmed Reservation": "--reservation-confirmed",
  Tentative: "--reservation-tentative",
  "Checked-out": "--reservation-checked-out",
  "Checked-in": "--reservation-checked-in",
  Cancelled: "--reservation-cancelled",
  "No Show": "--reservation-no-show",
  "No-Show (Surcharge)": "--reservation-no-show-surcharge",
  Block: "--reservation-blocked",
  "OUT OF ORDER": "--reservation-out-of-order",
  InvalidCC: "--reservation-invalid-card"
};

const statusClassNames: Record<ReservationStatus | "No-Show (Surcharge)" | "OUT OF ORDER" | "InvalidCC", string> = {
  Confirmed: "reservation-status-confirmed",
  Tentative: "reservation-status-tentative",
  "Checked-out": "reservation-status-checked-out",
  "Checked-in": "reservation-status-checked-in",
  Cancelled: "reservation-status-cancelled",
  "No Show": "reservation-status-no-show",
  "No-Show (Surcharge)": "reservation-status-no-show-surcharge",
  Blocked: "reservation-status-blocked",
  "OUT OF ORDER": "reservation-status-out-of-order",
  InvalidCC: "reservation-status-invalid-card"
};

export function propertyThemeStorageKey(propertyId: string) {
  return `staypilot:${propertyId}:property:theme`;
}

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

export function normalizePropertyTheme(value: unknown): ThemeSettings {
  const candidate = value && typeof value === "object" ? value as Partial<ThemeSettings> : {};
  const candidateColors = candidate.statusColors && typeof candidate.statusColors === "object"
    ? candidate.statusColors
    : {};
  const statusColors = Object.fromEntries(
    Object.entries(DEFAULT_PROPERTY_THEME.statusColors).map(([status, fallback]) => [
      status,
      isHexColor(candidateColors[status]) ? candidateColors[status] : fallback
    ])
  );
  const candidateRoomColors = candidate.roomStatusColors && typeof candidate.roomStatusColors === "object"
    ? candidate.roomStatusColors
    : {} as Partial<ThemeSettings["roomStatusColors"]>;
  const roomStatusColors = Object.fromEntries(
    roomStatusOptions.map(({ key }) => [key, isHexColor(candidateRoomColors[key])
      ? candidateRoomColors[key] : DEFAULT_PROPERTY_THEME.roomStatusColors[key]])
  ) as ThemeSettings["roomStatusColors"];

  return {
    mode: "light",
    autoDetect: false,
    accent: isHexColor(candidate.accent) ? candidate.accent : DEFAULT_PROPERTY_THEME.accent,
    statusColors,
    roomStatusColors
  };
}

export function applyPropertyTheme(theme: ThemeSettings) {
  if (typeof document === "undefined") return;
  const normalized = normalizePropertyTheme(theme);
  const root = document.documentElement;
  root.style.setProperty("--property-accent", normalized.accent);
  for (const { key } of roomStatusOptions) {
    root.style.setProperty(`--room-status-${key.replaceAll("_", "-")}`, normalized.roomStatusColors[key]);
  }
  for (const [status, variable] of Object.entries(reservationStatusCssVariables)) {
    root.style.setProperty(variable, normalized.statusColors[status]);
  }
}

export function reservationStatusClass(
  status: ReservationStatus | "No-Show (Surcharge)" | "OUT OF ORDER" | "InvalidCC",
  appearance: "pill" | "dot" = "pill"
) {
  return `${statusClassNames[status]} reservation-status-${appearance}`;
}
