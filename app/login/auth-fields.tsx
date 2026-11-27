"use client";

import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

export type MessageType = "info" | "success" | "error";

export function TextField({
  autoComplete,
  icon: Icon,
  label,
  maxLength,
  onChange,
  placeholder,
  type = "text",
  value
}: {
  autoComplete?: string;
  icon: LucideIcon;
  label: string;
  maxLength?: number;
  onChange: (value: string) => void;
  placeholder: string;
  type?: string;
  value: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-slate-600">{label}</span>
      <span className="flex h-[50px] items-center rounded-lg border border-slate-300 bg-white px-4 transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
        <Icon className="mr-3 size-[18px] shrink-0 text-slate-400" />
        <input
          autoComplete={autoComplete}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
          maxLength={maxLength ?? (type === "email" ? 100 : undefined)}
          required
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          type={type}
          value={value}
        />
      </span>
    </label>
  );
}

export function PasswordField({
  autoComplete,
  label,
  minLength,
  onChange,
  placeholder,
  setShowPassword,
  showPassword,
  value
}: {
  autoComplete: string;
  label: string;
  minLength?: number;
  onChange: (value: string) => void;
  placeholder: string;
  setShowPassword: Dispatch<SetStateAction<boolean>>;
  showPassword: boolean;
  value: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-slate-600">{label}</span>
      <span className="flex h-[50px] items-center rounded-lg border border-slate-300 bg-white px-4 transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
        <LockKeyhole className="mr-3 size-[18px] shrink-0 text-slate-400" />
        <input
          autoComplete={autoComplete}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          type={showPassword ? "text" : "password"}
          minLength={minLength}
          required
          value={value}
        />
        <button
          aria-label={showPassword ? "Hide password" : "Show password"}
          className="ml-2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          onClick={() => setShowPassword((current) => !current)}
          type="button"
        >
          {showPassword ? (
            <EyeOff className="size-[18px]" />
          ) : (
            <Eye className="size-[18px]" />
          )}
        </button>
      </span>
    </label>
  );
}

export function Message({ text, type }: { text: string; type: MessageType }) {
  if (!text) return null;

  const classes = {
    info: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:text-sky-200",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    error: "border-rose-200 bg-rose-50 text-rose-800"
  }[type];

  return (
    <p role={type === "error" ? "alert" : "status"} className={`rounded-lg border px-4 py-3 text-sm leading-relaxed ${classes}`}>
      {text}
    </p>
  );
}
