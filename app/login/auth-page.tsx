"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { ArrowLeft, Mail, Monitor, Moon, Phone, Sun, UserRound } from "lucide-react";
import {
  Message,
  PasswordField,
  TextField,
  authLinkClass,
  authPrimaryButtonClass,
  authSecondaryButtonClass,
  authSubtitleClass,
  authTitleClass,
  type MessageType
} from "./auth-fields";
import { authFont } from "./auth-font";
import { BandStrip, DmsWordmark, SkylineArt } from "./auth-skyline";
import { PasswordResetForm } from "./password-reset-form";
import { WorkspaceLoading } from "@/app/components/workspace-loading";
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

  const panelTitle = authMode === "login" ? "Sign in to DMS" : "Create your account";
  const panelSubtitle = authMode === "login"
    ? "Use your work email to continue"
    : "Add your property after signing in, or ask its owner to grant you access";
  const darkMode = colorScheme === "dark";
  const themeLabel = darkMode ? "Switch to light mode" : "Switch to dark mode";

  return (
    <main
      className={`auth-skyline ${authFont.className} relative grid min-h-svh grid-cols-1 bg-[#fff] lg:min-h-screen text-[#0f1b2d] dark:bg-[#07121f] dark:text-[#eef2f7] lg:grid-cols-2`}
    >
      {/* Sign-in side: logo, card, and the switch link, centred in the half */}
      <section className="flex min-h-svh min-w-0 flex-col lg:min-h-screen">
        <div className="flex flex-1 items-center justify-center px-6 pb-6 pt-12 sm:px-8 sm:pb-12 sm:pt-20 lg:py-12">
          <div className="flex w-full max-w-[440px] flex-col items-center gap-5 sm:gap-8">
            <DmsWordmark className="h-8 w-auto sm:h-10 text-[#042b4c] dark:text-white" />

            {/* The card shares the page colour (design "New design 1"): no border, same padding and width */}
            <div className="w-full sm:p-10">
              {passwordReset ? (
                <PasswordResetForm />
              ) : (
                <>
                  <div className="text-center">
                    <h1 className={authTitleClass}>{panelTitle}</h1>
                    <p className={authSubtitleClass}>{panelSubtitle}</p>
                  </div>

                  {authMode === "login" ? (
                    <form className="mt-6 sm:mt-8" onSubmit={handleLogin}>
                      <div className="space-y-4 sm:space-y-5">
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
                          <label className="flex cursor-pointer items-center gap-2 text-[#475467] dark:text-[#a9b6c6]">
                            <input
                              checked={rememberMe}
                              className="size-[18px] rounded accent-[#0868ef]"
                              onChange={(event) => setRememberMe(event.target.checked)}
                              type="checkbox"
                            />
                            Remember me
                          </label>
                          <Link className={authLinkClass} href="/forgot-password">
                            Forgot password?
                          </Link>
                        </div>
                      </div>

                      <Message className="mt-5" text={message} type={messageType} />

                      <button className={`${authPrimaryButtonClass} mt-6 sm:mt-8`} disabled={loading} type="submit">
                        <span aria-live="polite">{loading ? "Signing in..." : "Sign in"}</span>
                      </button>
                    </form>
                  ) : (
                    <form className="mt-6 sm:mt-8" onSubmit={handleRegister}>
                      <div className="space-y-4 sm:space-y-5">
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
                      </div>

                      <Message className="mt-5" text={message} type={messageType} />

                      <button className={`${authPrimaryButtonClass} mt-6 sm:mt-8`} disabled={loading} type="submit">
                        {loading ? "Creating account..." : "Create account"}
                      </button>
                    </form>
                  )}

                  <div className="my-4 flex items-center gap-3 text-[13px] text-[#667085] dark:text-[#8494a9]">
                    <span className="h-px flex-1 bg-[#e4e7ec] dark:bg-[#1b2c42]" />
                    <span>or</span>
                    <span className="h-px flex-1 bg-[#e4e7ec] dark:bg-[#1b2c42]" />
                  </div>

                  <button
                    className={authSecondaryButtonClass}
                    disabled={loading}
                    onClick={openDemoWorkspace}
                    type="button"
                  >
                    <Monitor className="size-[18px] text-[#475467] dark:text-[#a9b6c6]" strokeWidth={1.5} />
                    Explore demo workspace
                  </button>
                </>
              )}
            </div>

            <p className="flex flex-wrap items-center justify-center gap-1 text-sm text-[#475467] dark:text-[#a9b6c6]">
              {passwordReset ? (
                <Link className={authLinkClass} href="/login">
                  <ArrowLeft className="size-4" strokeWidth={1.5} />
                  Back to sign in
                </Link>
              ) : authMode === "login" ? (
                <>
                  New to DMS?
                  <button className={authLinkClass} disabled={loading} onClick={() => setAuthMode("register")} type="button">
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?
                  <button className={authLinkClass} disabled={loading} onClick={() => setAuthMode("login")} type="button">
                    Sign in
                  </button>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Narrow screens: the skyline panel is hidden, so the band closes the page */}
        <BandStrip className="block h-auto w-full lg:hidden" />
      </section>

      {/* Brand side: headline one module in from the edges, skyline standing on the band */}
      <section className="relative hidden overflow-hidden bg-[#eef2f6] dark:bg-[#0a2238] lg:block">
        {/* One module (1/9 of the panel) in from the edges; on short screens the headline shrinks with the height instead */}
        <p className="relative z-10 pl-[11.111%] pt-[min(11.111%,8.9vh)] text-[clamp(30px,min(3.333vw,5.333vh),64px)] font-medium leading-[1.2] tracking-[-0.01em] text-[#042b4c] dark:text-[#eef2f7]">
          Reservations, rooms
          <br />
          and rates in one
          <br />
          workspace
        </p>
        {/* Only on very wide, short screens (ultrawide) the art drops so the towers never reach the headline */}
        <div className="absolute inset-x-0" style={{ bottom: "min(0px, calc(71.9vh - 38.9vw - 24px))" }}>
          <SkylineArt className="block h-auto w-full" />
        </div>
        {/* Soft shadow cast by the form side onto the panel ("New design 1 with shadows") */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-[5] w-6 bg-[linear-gradient(to_right,rgba(4,43,76,0.09),rgba(4,43,76,0))] dark:bg-[linear-gradient(to_right,rgba(0,0,0,0.38),rgba(0,0,0,0))]"
        />
      </section>

      <button
        aria-label={themeLabel}
        aria-pressed={darkMode}
        className="absolute right-4 top-4 z-20 grid size-10 place-items-center rounded-lg border border-[#e4e7ec] bg-[#fff] text-[#475467] transition-colors hover:bg-[#f5f7fa] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0868ef] sm:right-12 sm:top-8 dark:border-[#2a3d55] dark:bg-[#0d1b2c] dark:text-[#a9b6c6] dark:hover:bg-[#12233a]"
        onClick={toggleColorScheme}
        title={themeLabel}
        type="button"
      >
        {darkMode ? <Sun className="size-[18px]" strokeWidth={1.5} /> : <Moon className="size-[18px]" strokeWidth={1.5} />}
      </button>
    </main>
  );
}
