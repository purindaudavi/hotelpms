"use client";

import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";

export type MessageType = "info" | "success" | "error";

// Shared styles for the sign-in pages (design "A · Skyline"). Plain hex colours on purpose:
// globals.css force-overrides the bg-white / slate classes in dark mode.
export const authTitleClass = "text-[28px] font-semibold leading-tight text-[#0f1b2d] outline-none dark:text-[#eef2f7]";
export const authSubtitleClass = "mt-2 text-[15px] leading-relaxed text-[#475467] dark:text-[#a9b6c6]";
export const authPrimaryButtonClass =
  "flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#0868ef] text-[15px] font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#0759d1] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0868ef] disabled:cursor-not-allowed disabled:opacity-65 disabled:active:scale-100";
export const authSecondaryButtonClass =
  "flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-[#d0d5dd] bg-[#fff] text-[15px] font-semibold text-[#0f1b2d] transition-[background-color,transform] duration-150 hover:bg-[#f5f7fa] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0868ef] disabled:cursor-not-allowed disabled:opacity-65 dark:border-[#2a3d55] dark:bg-[#0d1b2c] dark:text-[#eef2f7] dark:hover:bg-[#12233a]";
export const authLinkClass =
  "inline-flex items-center gap-2 rounded text-sm font-semibold text-[#0868ef] transition-colors hover:text-[#0646a8] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0868ef] disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60 dark:text-[#6aa5ff] dark:hover:text-[#9cc2ff]";
export const authLabelClass = "mb-2 block text-sm font-medium text-[#0f1b2d] dark:text-[#eef2f7]";
export const authHintClass = "text-sm leading-relaxed text-[#667085] dark:text-[#8494a9]";

const inputShellClass =
  "flex h-12 items-center rounded-control border border-[#d0d5dd] bg-[#fff] px-4 transition-[border-color,box-shadow] duration-150 focus-within:border-[#0868ef] focus-within:ring-4 focus-within:ring-[#0868ef]/15 dark:border-[#2a3d55] dark:bg-[#12233a] dark:focus-within:border-[#6aa5ff]";
const inputClass =
  "h-full min-w-0 flex-1 bg-transparent text-[15px] text-[#0f1b2d] outline-none placeholder:text-[#98a2b3] dark:text-[#eef2f7]";
const inputIconClass = "mr-3 size-[18px] shrink-0 text-[#98a2b3] dark:text-[#66768c]";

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
      <span className={authLabelClass}>{label}</span>
      <span className={inputShellClass}>
        <Icon className={inputIconClass} strokeWidth={1.5} />
        <input
          autoComplete={autoComplete}
          className={inputClass}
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
      <span className={authLabelClass}>{label}</span>
      <span className={inputShellClass}>
        <LockKeyhole className={inputIconClass} strokeWidth={1.5} />
        <input
          autoComplete={autoComplete}
          className={inputClass}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          type={showPassword ? "text" : "password"}
          minLength={minLength}
          required
          value={value}
        />
        <button
          aria-label={showPassword ? "Hide password" : "Show password"}
          className="ml-2 rounded-md p-1 text-[#667085] transition-colors hover:bg-[#f2f4f7] hover:text-[#0f1b2d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0868ef] dark:text-[#8494a9] dark:hover:bg-[#1b2c42] dark:hover:text-[#eef2f7]"
          onClick={() => setShowPassword((current) => !current)}
          type="button"
        >
          {showPassword ? (
            <EyeOff className="size-[18px]" strokeWidth={1.5} />
          ) : (
            <Eye className="size-[18px]" strokeWidth={1.5} />
          )}
        </button>
      </span>
    </label>
  );
}

export function Message({ text, type, className = "" }: { text: string; type: MessageType; className?: string }) {
  if (!text) return null;

  const classes = {
    info: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:text-sky-200",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    error: "border-rose-200 bg-rose-50 text-rose-800"
  }[type];

  return (
    <p role={type === "error" ? "alert" : "status"} className={`rounded-lg border px-4 py-3 text-sm leading-relaxed ${classes} ${className}`}>
      {text}
    </p>
  );
}
