"use client";

import { FormEvent, useEffect, useState } from "react";
import { usePropertyAccess } from "./property-access-gate";
import {
  Activity,
  BadgeCheck,
  Building2,
  CalendarDays,
  CircleDollarSign,
  KeyRound,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
  X
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { canOpenPropertyPage } from "@/app/lib/property-permissions";
import { propertyRoleLabel } from "@/app/lib/property-workspaces";
import { getAuthErrorMessage, resetPassword } from "@/app/lib/auth-api";
import { getUserInitials, type SessionUser } from "@/app/lib/current-user";
import {
  listFinancialTransactions,
  type BackendFinancialTransaction
} from "@/app/lib/transactions-api";
import {
  listWithdrawals,
  type WithdrawalListResponse
} from "@/app/lib/withdrawals-api";

type CurrentUserProfileDrawerProps = {
  open: boolean;
  onClose: () => void;
  user: SessionUser;
  onPasswordChanged: () => void;
  onSignOut: () => void;
  propertyId: string;
  propertyName: string;
  currency: string;
  accessibleModules: string[];
};

type FinancialResult<T> = { key: string; data: T | null };

export function CurrentUserProfileDrawer({
  open,
  onClose,
  user,
  onPasswordChanged,
  onSignOut,
  propertyId,
  propertyName,
  currency,
  accessibleModules
}: CurrentUserProfileDrawerProps) {
  const { role, permissions } = usePropertyAccess();
  const roleLabel = propertyRoleLabel(role);
  const authenticated = user.mode !== "demo" && role !== "demo";
  const showActivity = authenticated && canOpenPropertyPage(role, permissions, "financials/transactions");
  const showWithdrawals = authenticated && (role === "owner" || role === "administrator");
  const financialKey = propertyId + ":" + user.id;
  const [activity, setActivity] = useState<FinancialResult<BackendFinancialTransaction[]> | null>(null);
  const [withdrawalSummary, setWithdrawalSummary] = useState<FinancialResult<WithdrawalListResponse["totals"]> | null>(null);
  const personalActivity = activity?.key === financialKey ? activity.data : undefined;
  const withdrawalTotals = withdrawalSummary?.key === financialKey ? withdrawalSummary.data : undefined;
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [securityMessage, setSecurityMessage] = useState("");
  const [securityStatus, setSecurityStatus] = useState<"info" | "success" | "error">("info");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();
    setActivity(null);
    setWithdrawalSummary(null);
    if (showActivity) {
      void listFinancialTransactions(propertyId, { mine: true, limit: 6, signal: controller.signal })
        .then(({ transactions }) => {
          if (!controller.signal.aborted) setActivity({ key: financialKey, data: transactions });
        })
        .catch(() => {
          if (!controller.signal.aborted) setActivity({ key: financialKey, data: null });
        });
    }
    if (showWithdrawals) {
      void listWithdrawals(propertyId, { mine: true, status: "completed", limit: 1, signal: controller.signal })
        .then(({ totals }) => {
          if (!controller.signal.aborted) setWithdrawalSummary({ key: financialKey, data: totals });
        })
        .catch(() => {
          if (!controller.signal.aborted) setWithdrawalSummary({ key: financialKey, data: null });
        });
    }

    return () => controller.abort();
  }, [open, showActivity, showWithdrawals, propertyId, financialKey]);

  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose, open]);

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSecurityMessage("");
    setSecurityStatus("info");

    if (!currentPassword || !newPassword) {
      setSecurityMessage("Current password and new password are required.");
      setSecurityStatus("error");
      return;
    }

    if (newPassword.length < 6) {
      setSecurityMessage("Use at least 6 characters for the new password.");
      setSecurityStatus("error");
      return;
    }

    if (newPassword !== confirmPassword) {
      setSecurityMessage("New password and confirmation do not match.");
      setSecurityStatus("error");
      return;
    }

    setSavingPassword(true);
    try {
      const result = await resetPassword(currentPassword, newPassword);
      setSecurityMessage(`${result}. Sign in again to continue.`);
      setSecurityStatus("success");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      window.setTimeout(onPasswordChanged, 900);
    } catch (error) {
      setSecurityMessage(getAuthErrorMessage(error, "Password could not be reset."));
      setSecurityStatus("error");
    } finally {
      setSavingPassword(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end bg-slate-950/45"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        className="h-full w-full max-w-[680px] overflow-y-auto border-l border-line bg-white shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="current-user-profile-title"
      >
        {/* Phones: Logout and Close sit on one row at the top, the name below */}
        <header className="sticky top-0 z-10 flex items-start justify-between border-b border-line bg-white/95 px-6 py-6 backdrop-blur max-sm:flex-col-reverse max-sm:gap-3 max-sm:px-4 max-sm:py-4">
          <div className="flex min-w-0 items-center gap-4 max-sm:w-full max-sm:gap-3">
            <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full property-accent-soft text-xl font-bold property-accent-text">
              {getUserInitials(user)}
            </div>
            <div className="min-w-0">
              <h2 id="current-user-profile-title" className="truncate text-2xl font-bold max-sm:text-xl">{user.name}</h2>
              <p className="mt-1 text-sm font-semibold text-slate-600">{roleLabel}</p>
              <p className="mt-1 truncate text-sm text-slate-500">{user.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
            <button type="button" onClick={onSignOut} className="inline-flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
              <span>Logout</span>
              <LogOut aria-hidden="true" className="h-5 w-5" />
            </button>
            <button type="button" onClick={onClose} aria-label="Close profile" className="rounded-md border border-line p-2 text-slate-500 hover:bg-slate-50">
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="space-y-6 p-6 max-sm:space-y-4 max-sm:p-4">
          <section className="rounded-xl border border-line p-5">
            <SectionTitle icon={UserRound} title="Profile details" />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Detail icon={BadgeCheck} label="Employee No." value={user.empNo || "-"} />
              <Detail icon={Building2} label="Property role" value={roleLabel || "-"} />
              <Detail icon={CalendarDays} label="Session" value={user.mode === "demo" ? "Demo workspace" : "Authenticated"} />
              <Detail icon={Mail} label="Email" value={user.email} />
              <Detail icon={Phone} label="Phone" value={user.mobile || "-"} />
            </div>
          </section>

          <section className="rounded-xl border border-line p-5">
            <SectionTitle icon={Building2} title="Property access" />
            <div className="mt-4 rounded-lg bg-slate-50 p-4">
              <p className="font-semibold">{propertyName}</p>
              <p className="mt-1 text-sm text-slate-500">Property ID: {propertyId}</p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {accessibleModules.map((permission) => (
                <span key={permission} className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-slate-600">
                  {permission}
                </span>
              ))}
            </div>
          </section>

          {showWithdrawals && <section className="rounded-xl border border-line p-5">
            <SectionTitle icon={CircleDollarSign} title="My withdrawals" />
            <div className="mt-4">
              {withdrawalTotals === undefined ? <EmptyActivity text="Loading withdrawals..." />
                : withdrawalTotals === null ? <EmptyActivity text="Couldn't load withdrawals." />
                : <div className="grid gap-3 sm:grid-cols-2">
                  <Summary label="Completed withdrawals" value={String(withdrawalTotals.reduce((sum, item) => sum + item.count, 0))} />
                  <Summary label={"Withdrawals (" + currency + ")"} value={money(withdrawalTotals.find((item) => item.currency === currency)?.amount ?? 0, currency)} />
                </div>}
            </div>
          </section>}

          {showActivity && <section className="rounded-xl border border-line p-5">
            <SectionTitle icon={Activity} title="My recent financial actions" />
            <div className="mt-4 space-y-3">
              {personalActivity === undefined ? <EmptyActivity text="Loading activity..." />
                : personalActivity === null ? <EmptyActivity text="Couldn't load activity." />
                : personalActivity.length === 0 ? <EmptyActivity text="No financial activity recorded for this account." />
                : personalActivity.map((item) => (
                  <article key={item._id} className="rounded-lg border border-line p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{transactionLabel(item.source_type)}</p>
                        <p className="mt-1 text-sm text-slate-500">{item.description || item.source_number}</p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold">{money(item.amount, item.currency)}</p>
                    </div>
                    <p className="mt-2 text-xs text-slate-400">{dateTime(item.transaction_date)} &middot; {item.transaction_no}</p>
                  </article>
                ))}
            </div>
          </section>}

          <section className="rounded-xl border border-line p-5">
            <SectionTitle icon={ShieldCheck} title="Account security" />
            {user.mode === "demo" ? (
              <p className="mt-3 text-sm leading-6 text-slate-500">
                Demo access does not use backend credentials.
              </p>
            ) : (
              <form className="mt-4 space-y-4" onSubmit={handlePasswordSubmit}>
                <SecurityField
                  label="Current password"
                  onChange={setCurrentPassword}
                  placeholder="Enter current password"
                  value={currentPassword}
                />
                <SecurityField
                  label="New password"
                  onChange={setNewPassword}
                  placeholder="Enter new password"
                  value={newPassword}
                />
                <SecurityField
                  label="Confirm password"
                  onChange={setConfirmPassword}
                  placeholder="Confirm new password"
                  value={confirmPassword}
                />
                {securityMessage ? (
                  <p className={`rounded-lg border px-4 py-3 text-sm ${
                    securityStatus === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : securityStatus === "error"
                        ? "border-rose-200 bg-rose-50 text-rose-800"
                        : "border-sky-200 bg-sky-50 text-sky-800"
                  }`}>
                    {securityMessage}
                  </p>
                ) : null}
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex h-10 items-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4" />
                  {savingPassword ? "Updating..." : "Update password"}
                </button>
              </form>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}

function SectionTitle({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return <h3 className="flex items-center gap-2 text-lg font-bold"><Icon className="h-5 w-5 property-accent-text" />{title}</h3>;
}

function Detail({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return <div className="flex gap-3"><Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 break-words text-sm font-semibold">{value}</p></div></div>;
}

function SecurityField({
  label,
  onChange,
  placeholder,
  value
}: {
  label: string;
  onChange: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-slate-600">{label}</span>
      <input
        autoComplete="new-password"
        className="h-10 w-full rounded-md border border-line px-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        type="password"
        value={value}
      />
    </label>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-slate-50 p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>;
}

function EmptyActivity({ text }: { text: string }) {
  return <div className="rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">{text}</div>;
}

function money(value: number, currency: string) {
  return `${currency} ${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function dateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function transactionLabel(source: string) {
  return source.split("_").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}
