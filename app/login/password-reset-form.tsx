"use client";

import axios from "axios";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, KeyRound, Loader2, Mail, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { getAuthErrorMessage, requestPasswordReset, resetPasswordWithOtp } from "@/app/lib/auth-api";
import { Message, PasswordField, TextField } from "./auth-fields";

type ResetStep = "email" | "otp" | "password" | "success";
const resendDelayMs = 60 * 1000;
const submitClassName = "flex h-[50px] w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#0868ef] to-[#087cff] text-sm font-semibold text-white shadow-[0_10px_25px_rgba(8,124,255,0.23)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-65";
const linkClassName = "inline-flex items-center gap-2 rounded text-sm font-medium text-blue-600 transition hover:text-blue-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500";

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
      <Link className={linkClassName + " mb-7"} href="/login">
        <ArrowLeft className="size-4" />
        Back to sign in
      </Link>
      <span className="grid size-[70px] place-items-center rounded-xl bg-cyan-100/80">
        {step === "success" ? <CheckCircle2 className="size-9 text-emerald-600" strokeWidth={1.8} />
          : step === "email" ? <Mail className="size-9 text-[#087cff]" strokeWidth={1.8} />
          : step === "otp" ? <ShieldCheck className="size-9 text-[#087cff]" strokeWidth={1.8} />
          : <KeyRound className="size-9 text-[#087cff]" strokeWidth={1.8} />}
      </span>
      <h2 ref={heading} tabIndex={-1} className="login-panel-title mt-6 text-[32px] font-bold leading-tight tracking-tight text-[#071635] outline-none">
        {title}
      </h2>
      <p className="mt-3 text-[15px] leading-relaxed text-slate-500">
        {step === "email" && "Enter your account email to receive a six-digit reset code."}
        {step === "otp" && <>Enter the six-digit code sent to <strong className="break-all font-medium text-slate-700">{email}</strong>.</>}
        {step === "password" && "Choose a new password for your account. Your email code will be checked when you save it."}
        {step === "success" && "Your password has been reset. Sign in with your new password to continue."}
      </p>

      {step === "email" && (
        <form className="mt-7" onSubmit={sendCode}>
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
        <form className="mt-7" onSubmit={continueToPassword}>
          <fieldset disabled={busy} className="space-y-5">
            <Message text={notice} type="info" />
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-600">Verification code</span>
              <input
                aria-describedby="reset-code-help"
                autoComplete="one-time-code"
                className="h-[56px] w-full rounded-lg border border-slate-300 bg-white px-4 text-center font-mono text-2xl tracking-[0.45em] text-slate-900 outline-none transition placeholder:tracking-[0.3em] placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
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
            <p id="reset-code-help" className="text-sm leading-relaxed text-slate-500">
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
        <form className="mt-7" onSubmit={submitPassword}>
          <fieldset disabled={busy} className="space-y-5">
            <PasswordField autoComplete="new-password" label="New password" minLength={6} onChange={setNewPassword} placeholder="Use at least 6 characters" setShowPassword={setShowPassword} showPassword={showPassword} value={newPassword} />
            <PasswordField autoComplete="new-password" label="Confirm new password" minLength={6} onChange={setConfirmPassword} placeholder="Enter your new password again" setShowPassword={setShowConfirmation} showPassword={showConfirmation} value={confirmPassword} />
            <Message text={error} type="error" />
            <button className={submitClassName} disabled={busy} type="submit">
              {busy && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
              <span aria-live="polite">{busy ? "Resetting password..." : "Reset password"}</span>
            </button>
            <button className={linkClassName} onClick={() => changeStep("otp")} type="button">
              <ArrowLeft className="size-4" />
              Change code
            </button>
          </fieldset>
        </form>
      )}

      {step === "success" && (
        <Link className={submitClassName + " mt-7"} href="/login?reason=password-reset">Sign in</Link>
      )}
    </div>
  );
}
