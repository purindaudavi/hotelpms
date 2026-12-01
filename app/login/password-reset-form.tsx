"use client";

import axios from "axios";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, Mail, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { getAuthErrorMessage, requestPasswordReset, resetPasswordWithOtp } from "@/app/lib/auth-api";
import {
  Message,
  PasswordField,
  TextField,
  authHintClass,
  authLabelClass,
  authLinkClass,
  authPrimaryButtonClass,
  authSubtitleClass,
  authTitleClass
} from "./auth-fields";

type ResetStep = "email" | "otp" | "password" | "success";
const resendDelayMs = 60 * 1000;
const submitClassName = authPrimaryButtonClass;
const linkClassName = authLinkClass;

export function PasswordResetForm() {
  const [step, setStep] = useState<ResetStep>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resendAvailableAt, setResendAvailableAt] = useState(0);
  const [resendIn, setResendIn] = useState(0);
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  useEffect(() => {
    if (!resendAvailableAt || step === "success" || step === "email") return;
    function updateCountdown() {
      setResendIn(Math.max(0, Math.ceil((resendAvailableAt - Date.now()) / 1000)));
    }
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [resendAvailableAt, step]);

  async function sendCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (inFlight.current || (step !== "email" && Date.now() < resendAvailableAt)) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 100) {
      setError("Enter a valid email address.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const message = await requestPasswordReset(normalizedEmail);
      setEmail(normalizedEmail);
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setResendIn(60);
      setResendAvailableAt(Date.now() + resendDelayMs);
      setNotice(message);
      setStep("otp");
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, "Unable to send a code. Check your connection and try again."));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function continueToPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the six-digit code from your email.");
      return;
    }
    // The existing API validates the code together with the new password.
    setError("");
    setNotice("");
    setStep("password");
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    setError("");
    if (newPassword.length < 6) {
      setError("Use at least 6 characters for the password.");
      return;
    }
    if (new TextEncoder().encode(newPassword).length > 72) {
      setError("Password is too long. Choose a shorter password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The passwords do not match. Enter the same password in both fields.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      await resetPasswordWithOtp(email, otp, newPassword);
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setStep("success");
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, "Unable to reset your password. Check your connection and try again."));
      if (axios.isAxiosError(requestError) && requestError.response?.status === 400) {
        setNewPassword("");
        setConfirmPassword("");
        setOtp("");
        setStep("otp");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function changeStep(nextStep: ResetStep) {
    if (busy) return;
    setError("");
    setNotice("");
    setNewPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmation(false);
    if (nextStep === "email") setOtp("");
    setStep(nextStep);
  }

  const title = {
    email: "Forgot password?",
    otp: "Check your email",
    password: "Set a new password",
    success: "Password updated"
  }[step];

  return (
    <div>
      <div className="text-center">
        <span className="mx-auto mb-6 grid size-12 place-items-center rounded-xl bg-[#eaf2fe] dark:bg-[#12233a]">
          {step === "success" ? <CheckCircle2 className="size-6 text-[#16a34a] dark:text-[#4cc38a]" strokeWidth={1.5} />
            : step === "email" ? <Mail className="size-6 text-[#0868ef] dark:text-[#6aa5ff]" strokeWidth={1.5} />
            : step === "otp" ? <ShieldCheck className="size-6 text-[#0868ef] dark:text-[#6aa5ff]" strokeWidth={1.5} />
            : <KeyRound className="size-6 text-[#0868ef] dark:text-[#6aa5ff]" strokeWidth={1.5} />}
        </span>
        <h1 ref={heading} tabIndex={-1} className={authTitleClass}>
          {title}
        </h1>
        <p className={authSubtitleClass}>
        {step === "email" && "Enter your account email to receive a six-digit reset code."}
        {step === "otp" && <>Enter the six-digit code sent to <strong className="break-all font-semibold text-[#0f1b2d] dark:text-[#eef2f7]">{email}</strong>.</>}
        {step === "password" && "Choose a new password for your account. Your email code will be checked when you save it."}
        {step === "success" && "Your password has been reset. Sign in with your new password to continue."}
        </p>
      </div>

      {step === "email" && (
        <form className="mt-8" onSubmit={sendCode}>
          <fieldset disabled={busy} className="space-y-5">
            <TextField autoComplete="email" icon={Mail} label="Email address" onChange={setEmail} placeholder="name@property.com" type="email" value={email} />
            <Message text={error} type="error" />
            <button className={submitClassName} disabled={busy} type="submit">
              {busy && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
              <span aria-live="polite">{busy ? "Sending code..." : "Send reset code"}</span>
            </button>
          </fieldset>
        </form>
      )}

      {step === "otp" && (
        <form className="mt-8" onSubmit={continueToPassword}>
          <fieldset disabled={busy} className="space-y-5">
            <Message text={notice} type="info" />
            <label className="block">
              <span className={authLabelClass}>Verification code</span>
              <input
                aria-describedby="reset-code-help"
                autoComplete="one-time-code"
                className="h-14 w-full rounded-lg border border-[#d0d5dd] bg-[#fff] px-4 text-center font-mono text-2xl tracking-[0.45em] text-[#0f1b2d] outline-none transition-[border-color,box-shadow] duration-150 placeholder:tracking-[0.3em] placeholder:text-[#98a2b3] focus:border-[#0868ef] focus:ring-4 focus:ring-[#0868ef]/15 dark:border-[#2a3d55] dark:bg-[#12233a] dark:text-[#eef2f7] dark:focus:border-[#6aa5ff]"
                inputMode="numeric"
                maxLength={6}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
                pattern="[0-9]{6}"
                placeholder="000000"
                required
                type="text"
                value={otp}
              />
            </label>
            <p id="reset-code-help" className={authHintClass}>
              Codes expire after 10 minutes and allow up to 5 attempts. Check your spam folder if the email has not arrived.
            </p>
            <Message text={error} type="error" />
            <button className={submitClassName} disabled={busy || otp.length !== 6} type="submit">Continue</button>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <button className={linkClassName + " disabled:no-underline disabled:opacity-60"} disabled={busy || resendIn > 0} onClick={() => void sendCode()} type="button">
                {busy ? "Sending code..." : resendIn > 0 ? "Resend code in " + resendIn + "s" : "Resend code"}
              </button>
              <button className={linkClassName} onClick={() => changeStep("email")} type="button">Change email</button>
            </div>
          </fieldset>
        </form>
      )}

      {step === "password" && (
        <form className="mt-8" onSubmit={submitPassword}>
          <fieldset disabled={busy} className="space-y-5">
            <PasswordField autoComplete="new-password" label="New password" minLength={6} onChange={setNewPassword} placeholder="Use at least 6 characters" setShowPassword={setShowPassword} showPassword={showPassword} value={newPassword} />
            <PasswordField autoComplete="new-password" label="Confirm new password" minLength={6} onChange={setConfirmPassword} placeholder="Enter your new password again" setShowPassword={setShowConfirmation} showPassword={showConfirmation} value={confirmPassword} />
            <Message text={error} type="error" />
            <button className={submitClassName} disabled={busy} type="submit">
              {busy && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
              <span aria-live="polite">{busy ? "Resetting password..." : "Reset password"}</span>
            </button>
            <button className={linkClassName} onClick={() => changeStep("otp")} type="button">
              <ArrowLeft className="size-4" strokeWidth={1.5} />
              Change code
            </button>
          </fieldset>
        </form>
      )}

      {step === "success" && (
        <Link className={submitClassName + " mt-8"} href="/login?reason=password-reset">Sign in</Link>
      )}
    </div>
  );
}
