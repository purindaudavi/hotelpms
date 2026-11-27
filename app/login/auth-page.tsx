"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import {
  Building2,
  LogIn,
  Mail,
  Monitor,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  UserPlus,
  UserRound
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Message, PasswordField, TextField, type MessageType } from "./auth-fields";
import { PasswordResetForm } from "./password-reset-form";
import { WorkspaceLoading } from "@/app/components/workspace-loading";
import { appName } from "@/app/data/pms-data";
import { useColorScheme } from "@/app/components/hooks/use-color-scheme";
import { getAuthErrorMessage, loginUser, registerUser } from "@/app/lib/auth-api";
import { hasStoredWorkspaceSession, storeDemoSession } from "@/app/lib/current-user";
import { workspaceDestination } from "@/app/lib/property-workspaces";


const rememberedEmailKey = "staypilot-remembered-email";
const workspacePath = "/properties/demo/dashboard";

type AuthMode = "login" | "register";
type AuthProgress = "idle" | "signing-in" | "opening-workspace" | "registering";

const initialRegisterForm = {
  name: "",
  email: "",
  password: "",
  mobile: ""
};

export function AuthPage({ passwordReset = false }: { passwordReset?: boolean }) {
  const router = useRouter();
  const { colorScheme, toggleColorScheme } = useColorScheme();
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [registerForm, setRegisterForm] = useState(initialRegisterForm);
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [progress, setProgress] = useState<AuthProgress>("idle");
  const loading = progress !== "idle";
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<MessageType>("info");

  const brandName = appName.replace(/\s+PMS$/i, "");

  useEffect(() => {
    if (passwordReset) return;
    const rememberedEmail = window.localStorage.getItem(rememberedEmailKey);
    const params = new URLSearchParams(window.location.search);
    const reason = params.get("reason");

    if (rememberedEmail) {
      setEmail(rememberedEmail);
      setRememberMe(true);
    }

    if (reason === "session-expired") {
      showMessage("Your session expired. Sign in again to continue.", "info");
      return;
    }

    if (reason === "password-reset") {
      showMessage("Password updated. Sign in again with your new password.", "success");
      return;
    }

    if (hasStoredWorkspaceSession()) {
      setProgress("opening-workspace");
      void workspaceDestination().then((path) => router.replace(path)).catch(() => router.replace("/properties"));
    }
  }, [router, passwordReset]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    showMessage("", "info");

    if (!email.trim() || !password) {
      showMessage("Enter your email address and password.", "error");
      return;
    }

    setProgress("signing-in");
    try {
      await loginUser({ email: email.trim(), password });
      if (rememberMe) {
        window.localStorage.setItem(rememberedEmailKey, email.trim());
      } else {
        window.localStorage.removeItem(rememberedEmailKey);
      }
      setProgress("opening-workspace");
      router.push(await workspaceDestination().catch(() => "/properties"));
    } catch (error) {
      setProgress("idle");
      showMessage(getAuthErrorMessage(error, "Sign in failed. Check your email and password."), "error");
    }
  }

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    showMessage("", "info");

    const name = registerForm.name.trim();
    const registerEmail = registerForm.email.trim().toLowerCase();
    const mobile = registerForm.mobile.trim();

    if (!name || !registerEmail || !registerForm.password || !mobile) {
      showMessage("Name, email, password and mobile are required.", "error");
      return;
    }

    if (registerForm.password.length < 6) {
      showMessage("Use at least 6 characters for the password.", "error");
      return;
    }
    if (new TextEncoder().encode(registerForm.password).length > 72) {
      showMessage("Password is too long. Choose a shorter password.", "error");
      return;
    }

    setProgress("registering");
    try {
      const result = await registerUser({
        name,
        email: registerEmail,
        password: registerForm.password,
        mobile
      });
      setAuthMode("login");
      setEmail(registerEmail);
      setPassword("");
      setRegisterForm(initialRegisterForm);
      showMessage(`${result}. You can sign in now.`, "success");
    } catch (error) {
      showMessage(getAuthErrorMessage(error, "Registration failed. Try another email address."), "error");
    } finally {
      setProgress("idle");
    }
  }

  function openDemoWorkspace() {
    storeDemoSession();
    setProgress("opening-workspace");
    router.push(workspacePath);
  }

  function showMessage(text: string, type: MessageType) {
    setMessage(text);
    setMessageType(type);
  }

  if (progress === "opening-workspace") return <WorkspaceLoading />;

  const panelTitle = authMode === "login" ? "Welcome back" : "Create your account";
  const panelSubtitle = authMode === "login"
    ? "Sign in to access your property workspace."
    : "Add your property after signing in, or ask its owner to grant you access.";

  return (
    <main className="login-root grid min-h-screen bg-[#f7f9fc] lg:grid-cols-[minmax(0,1.08fr)_minmax(500px,0.92fr)]">
      <section className="relative hidden overflow-hidden bg-[#02070c] px-[clamp(28px,3.1vw,54px)] text-white lg:block">
        <Image
          alt="Destination Management System dashboard with live arrivals, occupancy, revenue, and operations overview"
          className="pointer-events-none object-cover object-center"
          fill
          priority
          sizes="54vw"
          src="/assets/login-dashboard-showcase.png"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[38%] bg-gradient-to-b from-[#02070c]/45 via-[#02070c]/10 to-transparent" />

        <div className="relative z-10 mx-auto w-full max-w-[815px] pt-[clamp(28px,4.8vh,62px)]">
          <div className="flex items-center gap-4">
            <span className="grid size-12 place-items-center rounded-xl border border-white/20 bg-white/[0.025] shadow-[0_10px_30px_rgba(0,119,255,0.12)] xl:size-14">
              <Image src="/assets/destination-management-system-app-icon.png" alt="" width={32} height={32} className="size-8 object-contain xl:size-9" />
            </span>
            <div>
              <p className="text-[24px] font-bold leading-none tracking-[-0.04em] xl:text-[28px]">
                {brandName}
              </p>
              <p className="mt-1.5 text-xs text-slate-400 xl:mt-2 xl:text-sm">
                Cloud Property Management System
              </p>
            </div>
          </div>

          <h1 className="mt-5 max-w-[670px] text-[clamp(34px,3vw,51px)] font-bold leading-[1.08] tracking-[-0.045em] xl:mt-7">
            Everything your property
            <br />
            needs, in <span className="text-[#087cff]">one workspace.</span>
          </h1>
          <p className="mt-3 max-w-[590px] text-[clamp(14px,1.15vw,19px)] leading-relaxed text-slate-400 xl:mt-4">
            Manage reservations, rooms, rates, availability, guests, invoices
            and daily hotel operations with clarity.
          </p>
        </div>
      </section>

      <section className="login-auth-pane relative flex min-h-screen items-center justify-center overflow-hidden bg-[linear-gradient(180deg,#ffffff_0%,#f8fafc_52%,#edf5ff_100%)] px-5 py-10 sm:px-8 lg:px-10">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-2 bg-[linear-gradient(90deg,#087cff,#14b8a6,#f59e0b)]" />
        <button
          aria-label={colorScheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          aria-pressed={colorScheme === "dark"}
          className="absolute right-5 top-6 z-20 grid size-11 place-items-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 sm:right-8"
          onClick={toggleColorScheme}
          title={colorScheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          type="button"
        >
          {colorScheme === "dark" ? <Moon className="size-5" /> : <Sun className="size-5" />}
        </button>
        <div className="login-card relative z-10 w-full max-w-[515px] rounded-2xl border border-slate-200/80 bg-white p-7 shadow-[0_24px_70px_rgba(15,23,42,0.13)] sm:p-10 lg:p-[42px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid size-11 place-items-center rounded-xl bg-cyan-50">
              <Image src="/assets/destination-management-system-app-icon.png" alt="" width={28} height={28} className="size-7 object-contain" />
            </span>
            <div>
              <p className="text-xl font-bold tracking-tight text-slate-950">
                {brandName}
              </p>
              <p className="text-xs text-slate-500">Property Management System</p>
            </div>
          </div>

          {passwordReset ? (
            <PasswordResetForm />
          ) : (
            <>
              <span className="grid size-[70px] place-items-center rounded-xl bg-cyan-100/80">
                <Building2 className="size-9 text-[#087cff]" strokeWidth={1.8} />
              </span>

              <fieldset disabled={loading} className="login-mode-switch mt-6 flex rounded-lg border border-slate-200 bg-slate-50 p-1">
                <ModeButton active={authMode === "login"} icon={LogIn} label="Sign in" onClick={() => setAuthMode("login")} />
                <ModeButton active={authMode === "register"} icon={UserPlus} label="Register" onClick={() => setAuthMode("register")} />
              </fieldset>

              <h2 className="login-panel-title mt-6 text-[35px] font-bold leading-none tracking-tight text-[#071635]">
                {panelTitle}
              </h2>
              <p className="mt-3 text-[15px] text-slate-500">
                {panelSubtitle}
              </p>

              {authMode === "login" ? (
                <form className="mt-8 space-y-5" onSubmit={handleLogin}>
                  <TextField
                    autoComplete="email"
                    icon={Mail}
                    label="Email address"
                    onChange={setEmail}
                    placeholder="name@property.com"
                    type="email"
                    value={email}
                  />

                  <PasswordField
                    autoComplete="current-password"
                    label="Password"
                    onChange={setPassword}
                    placeholder="Enter your password"
                    setShowPassword={setShowPassword}
                    showPassword={showPassword}
                    value={password}
                  />

                  <div className="flex items-center justify-between gap-4 text-sm">
                    <label className="flex cursor-pointer items-center gap-2.5 text-slate-500">
                      <input
                        checked={rememberMe}
                        className="size-5 rounded border-slate-300 accent-blue-600"
                        onChange={(event) => setRememberMe(event.target.checked)}
                        type="checkbox"
                      />
                      Remember me
                    </label>
                    <Link
                      className="font-medium text-blue-600 transition hover:text-blue-800 hover:underline"
                      href="/forgot-password"
                    >
                      Forgot password?
                    </Link>
                  </div>

                  <Message text={message} type={messageType} />

                  <button
                    className="flex h-[50px] w-full items-center justify-center rounded-lg bg-gradient-to-r from-[#0868ef] to-[#087cff] text-sm font-semibold text-white shadow-[0_10px_25px_rgba(8,124,255,0.23)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-65"
                    disabled={loading}
                    type="submit"
                  >
                    <span aria-live="polite">{loading ? "Signing in..." : "Sign in"}</span>
                  </button>
                </form>
              ) : (
                <form className="mt-8 space-y-4" onSubmit={handleRegister}>
                  <TextField
                    autoComplete="name"
                    icon={UserRound}
                    label="Full name"
                    maxLength={100}
                    onChange={(value) => setRegisterForm((current) => ({ ...current, name: value }))}
                    placeholder="Asiri Perera"
                    value={registerForm.name}
                  />
                  <TextField
                    autoComplete="email"
                    icon={Mail}
                    label="Email address"
                    onChange={(value) => setRegisterForm((current) => ({ ...current, email: value }))}
                    placeholder="name@property.com"
                    type="email"
                    value={registerForm.email}
                  />
                  <PasswordField
                    autoComplete="new-password"
                    label="Password"
                    onChange={(value) => setRegisterForm((current) => ({ ...current, password: value }))}
                    placeholder="Create a password"
                    setShowPassword={setShowPassword}
                    showPassword={showPassword}
                    value={registerForm.password}
                  />
                  <TextField
                    autoComplete="tel"
                    icon={Phone}
                    label="Mobile"
                    maxLength={15}
                    onChange={(value) => setRegisterForm((current) => ({ ...current, mobile: value }))}
                    placeholder="070 355 1339"
                    type="tel"
                    value={registerForm.mobile}
                  />

                  <Message text={message} type={messageType} />

                  <button
                    className="flex h-[50px] w-full items-center justify-center rounded-lg bg-gradient-to-r from-[#0868ef] to-[#087cff] text-sm font-semibold text-white shadow-[0_10px_25px_rgba(8,124,255,0.23)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-65"
                    disabled={loading}
                    type="submit"
                  >
                    {loading ? "Creating account..." : "Create account"}
                  </button>
                </form>
              )}

              <div className="my-6 flex items-center gap-4 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                <span>or</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                className="login-demo-button flex h-[50px] w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-[#102044] transition hover:border-blue-300 hover:bg-blue-50/50"
                disabled={loading}
                onClick={openDemoWorkspace}
                type="button"
              >
                <Monitor className="size-[18px]" />
                Explore demo workspace
              </button>
            </>
          )}

          <p className="mt-7 flex items-center justify-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="size-4" />
            Secure access <span aria-hidden="true">-</span> Activity audited
          </p>
        </div>
      </section>
    </main>
  );
}

function ModeButton({
  active,
  icon: Icon,
  label,
  onClick
}: {
  active: boolean;
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-md text-sm font-semibold transition ${
        active ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
      }`}
      onClick={onClick}
      type="button"
    >
      <Icon className="size-4" />
      {label}
    </button>
  );
}

