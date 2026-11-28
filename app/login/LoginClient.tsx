"use client";

import { Suspense, useEffect, useRef } from "react";
import Script from "next/script";
import { createClient } from "@supabase/supabase-js";
import AccountWelcome from "../components/AccountWelcome";
import { funnelContext, trackFunnel } from "../../lib/funnel-tracking";
import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "../lib/supabase";

const EMAIL_PREFILL_KEY = "myememorial:account-email-prefill";

function LoginContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
 const mode = searchParams.get("mode") || "access";

const requestedRedirect = searchParams.get("redirect");
const redirectTo =
  requestedRedirect && requestedRedirect.startsWith("/") &&
  !requestedRedirect.startsWith("//") && !/[\\\r\n]/.test(requestedRedirect)
    ? requestedRedirect
    : mode === "signup" ? "/create" : "/my-memorials";
const isBuilderReturnMode = mode === "builder-return";
const [builderReturnVerified, setBuilderReturnVerified] = useState(false);
const isFreeBuilderReturn = redirectTo.startsWith("/create?") &&
  new URLSearchParams(redirectTo.split("?")[1]).get("plan") === "free";
  const prefilledEmail = searchParams.get("email") || "";
  const isSignupMode = mode === "signup";
  const isForgotPasswordMode = mode === "forgot-password";
  const [resetRequested, setResetRequested] = useState(false);
  const accountViewRef = useRef("");
  useEffect(() => {
    if (!["choice", "signup", "login"].includes(mode)) return;
    const view = `${mode}:${redirectTo}`;
    if (accountViewRef.current === view) return;
    accountViewRef.current = view;
    trackFunnel("account_screen_opened", { ...funnelContext(redirectTo), account_screen: mode });
  }, [mode, redirectTo]);

  const isBackupMode = mode === "backup";
const isAccessChoiceMode = mode === "access";
const [isSubmitting, setIsSubmitting] = useState(false);
  const [email, setEmail] = useState(prefilledEmail);
  const [confirmEmail, setConfirmEmail] = useState("");
  // Keep email prefill in tab storage rather than in a recorded link URL.
  function rememberEmailPrefill() {
    try { sessionStorage.setItem(EMAIL_PREFILL_KEY, email); } catch { /* Prefill is optional. */ }
  }
  useEffect(() => {
    if (!isSignupMode && !isForgotPasswordMode) return;
    try {
      const saved = sessionStorage.getItem(EMAIL_PREFILL_KEY);
      sessionStorage.removeItem(EMAIL_PREFILL_KEY);
      if (!prefilledEmail && saved) setEmail(saved);
    } catch { /* Signup still works when tab storage is unavailable. */ }
  }, [isSignupMode, isForgotPasswordMode, prefilledEmail]);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [backupMemorials, setBackupMemorials] = useState<
  Array<{
    id: number;
    slug: string;
    fullName: string;
  }>
>([]);
  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const submitLockRef = useRef(false);
  const isChoiceMode = mode === "choice";
  useEffect(() => {
    if (!isBuilderReturnMode) return;
    let active = true;
    void supabase.auth.getUser().then(({ data: { user } }) => {
      if (active) setBuilderReturnVerified(Boolean(user));
    });
    return () => { active = false; };
  }, [isBuilderReturnMode]);

  useEffect(() => {
  async function checkUser() {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user && isSignupMode) {
      router.push(redirectTo);
    }
  }

  checkUser();
}, [router, redirectTo, isSignupMode]);
useEffect(() => {
  const renderTurnstile = () => {
    const turnstile = (window as any).turnstile;

    if (
      turnstile &&
      turnstileRef.current &&
      turnstileRef.current.childElementCount === 0
    ) {
      turnstile.render(turnstileRef.current, {
        sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
      });
    }
  };

  renderTurnstile();

  const timer = setTimeout(renderTurnstile, 500);

  return () => clearTimeout(timer);
}, []);
async function openBackupMemorial(memorial: {
  id: number;
  slug: string;
  fullName: string;
}) {
  setMessage("");
  setIsSubmitting(true);

  try {
    const response = await fetch(
      "/api/backup-login",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          memorialId: memorial.id,
          email,
          password,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      setMessage(
        result.error ||
          "Backup Person access could not be completed."
      );
      setIsSubmitting(false);
      return;
    }

    window.location.assign(
      `/memorial/${memorial.slug}/manage`
    );
  } catch (error) {
    console.error(
      "BACKUP PERSON LOGIN ERROR:",
      error
    );

    setMessage(
      "Backup Person access could not be completed."
    );
    setIsSubmitting(false);
  }
}
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");
    setIsSubmitting(true);

    
      if (!email || (!password && !isForgotPasswordMode)) {
  setMessage("Please enter your email and password.");
  setIsSubmitting(false);
  return;
}

if (
  isSignupMode &&
  email.trim().toLowerCase() !== confirmEmail.trim().toLowerCase()
) {
  setMessage("Email addresses do not match.");
  setIsSubmitting(false);
  return;
}
    const captchaToken = (
  document.querySelector('[name="cf-turnstile-response"]') as HTMLInputElement
)?.value;

if (!captchaToken) {
  setMessage("Please complete the captcha verification.");
  setIsSubmitting(false);
  return;
}

const captchaRes = await fetch("/api/verify-captcha", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ token: captchaToken }),
});

if (!captchaRes.ok) {
  setMessage("Captcha verification failed. Please try again.");
  setIsSubmitting(false);
  return;
}
if (isForgotPasswordMode) {
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/login?mode=reset-password`,
    });
    if (error && (!error.status || error.status >= 500)) {
      setMessage("We couldn’t process your request right now. Please try again later.");
    } else {
      setResetRequested(true);
    }
  } catch {
    setMessage("We couldn’t process your request right now. Please try again later.");
  } finally {
    (window as any).turnstile?.reset();
    setIsSubmitting(false);
  }
  return;
}
if (isSignupMode && password !== confirmPassword) {
  setMessage("Passwords do not match.");

  const turnstile = (window as any).turnstile;

  if (turnstile) {
    turnstile.reset();
  }

  setIsSubmitting(false);
  return;
}
if (isBackupMode) {
  try {
    const response = await fetch(
      "/api/backup-login/find",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      setMessage(
        result.error ||
          "Backup Person email or password is incorrect."
      );

      const turnstile =
        (window as any).turnstile;

      if (turnstile) {
        turnstile.reset();
      }

      setIsSubmitting(false);
      return;
    }

    const memorials = Array.isArray(
      result.memorials
    )
      ? result.memorials
      : [];

    if (memorials.length === 0) {
      setMessage(
        "No Living MyEMemorial was found for those Backup Person credentials."
      );
      setIsSubmitting(false);
      return;
    }

    if (memorials.length === 1) {
      await openBackupMemorial(
        memorials[0]
      );
      return;
    }

    setBackupMemorials(memorials);
    setIsSubmitting(false);
    return;
  } catch (error) {
    console.error(
      "BACKUP PERSON LOOKUP ERROR:",
      error
    );

    setMessage(
      "Backup Person login could not be completed."
    );
    setIsSubmitting(false);
    return;
  }
}
    if (isSignupMode) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${
            window.location.origin
          }${redirectTo}`,
        },
      });

      if (error) {
        setMessage(error.message);
        setIsSubmitting(false);
        return;
      }

      // Supabase can return an obfuscated empty identities array for existing accounts.
      if (data.user && (data.session || (data.user.identities?.length ?? 0) > 0)) {
        trackFunnel(data.session ? "sign_up" : "signup_confirmation_required", { ...funnelContext(redirectTo), method: "email" });
      }
      if (!data.session) {
        setMessage("Please check your email to confirm your account. After confirming, sign in here to continue.");
        setIsSubmitting(false);
        return;
      }
      setMessage("Account created. Continuing...");

window.location.assign(redirectTo);
return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
  setMessage(error.message);
  setIsSubmitting(false);
  return;
}

    trackFunnel("login", { ...funnelContext(redirectTo), method: "email" });
    window.location.assign(redirectTo);
  }
  if (isBuilderReturnMode) {
    return (
      <main data-clarity-mask="true" className="flex min-h-screen items-center justify-center bg-stone-100 px-4">
        <section className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-sm">
          <h1 data-clarity-unmask="true" className="text-3xl font-bold text-stone-900">
            {builderReturnVerified ? "You Are Signed In" : "Sign In to Continue"}
          </h1>
          <p data-clarity-unmask="true" className="mt-4 text-base leading-7 text-stone-700">
            {builderReturnVerified
              ? "Return to your original Builder tab and select ‘I Have Signed In — Continue.’ Your work is waiting there."
              : "Please sign in before returning to your Builder."}
          </p>
          {!builderReturnVerified && (
            <a data-clarity-unmask="true" href={`/login?mode=choice&redirect=${encodeURIComponent("/login?mode=builder-return")}`}
              className="mt-6 block rounded-full bg-stone-900 px-6 py-3 text-base font-bold text-white">
              Sign In or Create Account
            </a>
          )}
        </section>
      </main>
    );
  }
  if (isAccessChoiceMode) {
  return (
    <main data-clarity-mask="true" className="flex min-h-screen items-center justify-center bg-stone-100 px-4">
      <div className="w-full max-w-xl rounded-3xl bg-white p-8 shadow-sm">
        <h1 data-clarity-unmask="true" className="text-4xl font-bold text-stone-900">
          Log In to MyEMemorial
        </h1>

        <p data-clarity-unmask="true" className="mt-3 text-base leading-7 text-stone-600">
          Choose how you would like to access MyEMemorial.
        </p>

        <a
          href={`/login?mode=login&redirect=${encodeURIComponent(
            redirectTo
          )}`}
          className="mt-7 block rounded-2xl border border-stone-300 bg-white p-6 transition hover:bg-stone-50"
        >
          <span data-clarity-unmask="true" className="block text-xl font-bold text-stone-900">
            MyEMemorial Member Login
          </span>

          <span data-clarity-unmask="true" className="mt-2 block text-base leading-7 text-stone-600">
            Log in to create, edit, and manage memorials that belong to you.
          </span>
        </a>

        <a
          href="/login?mode=backup"
          className="mt-5 block rounded-2xl border border-stone-300 bg-stone-900 p-6 text-white transition hover:bg-stone-700"
        >
          <span data-clarity-unmask="true" className="block text-xl font-bold">
            Backup Person Login
          </span>

          <span data-clarity-unmask="true" className="mt-2 block text-base leading-7 text-stone-200">
            Access a Living MyEMemorial when someone has assigned you as their Backup Person.
          </span>
        </a>
      </div>
    </main>
  );
}
if (isChoiceMode) {
  const welcome = <AccountWelcome living={funnelContext(redirectTo).memorial_type === "living"} />;
  const signInLink = (
    <a data-clarity-unmask="true"
      href={`/login?mode=login&redirect=${encodeURIComponent(redirectTo)}`}
      className={isFreeBuilderReturn
        ? "mt-3 flex min-h-11 items-center justify-center rounded-full px-4 text-center text-base font-semibold text-stone-800 underline underline-offset-4 hover:bg-stone-100"
        : "mt-6 block w-full rounded-full border border-stone-300 bg-white px-6 py-3 text-center text-base font-semibold text-stone-800 hover:bg-stone-100"}
    >
      {isFreeBuilderReturn ? "Already have an account? Sign in" : "I Already Have an Account"}
    </a>
  );

  return (
    <main data-clarity-mask="true" className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,#f1eadb,#faf7f0_65%)] px-4 py-8">
      <div className="w-full max-w-lg rounded-3xl border border-[#e5d8c7] bg-[#fffdf8] p-6 shadow-sm md:p-8">
        {!isFreeBuilderReturn && welcome}
        <h1 data-clarity-unmask="true" className={`text-center text-2xl font-bold text-blue-950 ${isFreeBuilderReturn ? "" : "mt-5"}`}>
          {isFreeBuilderReturn ? "Create your free account to continue" : "Continue to MyEMemorial"}
        </h1>

        <p data-clarity-unmask="true" className="mt-3 text-base text-stone-600">
          {isFreeBuilderReturn
            ? "Create an account to save and publish your MyEMemorial. No payment is required."
            : "Do you already have an account?"}
        </p>

        {!isFreeBuilderReturn && signInLink}
        <a data-clarity-unmask="true"
          onClick={rememberEmailPrefill} href={`/login?mode=signup&redirect=${encodeURIComponent(redirectTo)}`}
          className="mt-4 block w-full rounded-full bg-stone-900 px-6 py-3 text-center text-base font-semibold text-white hover:bg-stone-700"
        >
          {isFreeBuilderReturn ? "Create Free Account" : "Create New Account"}
        </a>
        {isFreeBuilderReturn && (
          <>
            {signInLink}
            <div className="mt-5">{welcome}</div>
          </>
        )}
      </div>
    </main>
  );
}
  return (
    <main data-clarity-mask="true" className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,#f1eadb,#faf7f0_65%)] px-4 py-8">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-3xl border border-[#e5d8c7] bg-[#fffdf8] p-6 shadow-sm md:p-8"
      >
       <AccountWelcome living={funnelContext(redirectTo).memorial_type === "living"} />
        <h1 data-clarity-unmask="true" className="mt-5 text-center text-2xl font-bold text-blue-950">
  {isForgotPasswordMode
    ? "Forgot your password?"
    : isSignupMode
    ? "Create Account"
    : isBackupMode
      ? "Backup Person Login"
      : "MyEMemorial Member Login"}
</h1>

     

<p data-clarity-unmask="true" className="mt-2 text-base leading-7 text-stone-600">
  {isForgotPasswordMode
    ? "Enter the email address you use for MyEMemorial."
    : isSignupMode
    ? "Create your account to begin preserving the memories that matter most."
    : isBackupMode
      ? "Enter the email address and password assigned to you by the owner of the Living MyEMemorial."
      : "Log in to access and manage your MyEMemorials."}
</p>

        <div className="mt-6 space-y-4">
  <label className="block">
    <span data-clarity-unmask="true" className="mb-2 block text-base font-semibold text-stone-700">
      Email Address
    </span>

    <input data-clarity-mask="true"
      type="email"
      placeholder="Email"
      autoComplete="email"
      value={email}
      onChange={(e) => setEmail(e.target.value)}
      className="w-full rounded-2xl border border-stone-300 px-4 py-3"
      required
    />
  </label>

  {isSignupMode && (
    <label className="block">
      <span data-clarity-unmask="true" className="mb-2 block text-base font-semibold text-stone-700">
        Confirm Email Address
      </span>

      <input data-clarity-mask="true"
        type="email"
        placeholder="Confirm Email"
        autoComplete="email"
        value={confirmEmail}
        onChange={(e) => setConfirmEmail(e.target.value)}
        className="w-full rounded-2xl border border-stone-300 px-4 py-3"
        required
      />
    </label>
  )}

  {!isForgotPasswordMode && <label className="block">
    <span data-clarity-unmask="true" className="mb-2 block text-base font-semibold text-stone-700">
      {isSignupMode ? "Create Password" : "Password"}
    </span>

    <div className="relative">
      <input data-clarity-mask="true"
        type={showPassword ? "text" : "password"}
        placeholder={isSignupMode ? "Create Password" : "Password"}
        autoComplete={isSignupMode ? "new-password" : "current-password"}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="w-full rounded-2xl border border-stone-300 px-4 py-3 pr-14"
        required
      />

      <button
        type="button"
        onClick={() => setShowPassword((previous) => !previous)}
        className="absolute inset-y-0 right-0 flex w-14 items-center justify-center rounded-r-2xl text-stone-600 hover:bg-stone-100 hover:text-stone-900"
        aria-label={showPassword ? "Hide password" : "Show password"}
        title={showPassword ? "Hide password" : "Show password"}
      >
        {showPassword ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 3l18 18" />
            <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
            <path d="M9.9 4.2A10.5 10.5 0 0 1 12 4c5.5 0 9.5 4.8 10 8-.2 1.2-.9 2.6-2 3.8" />
            <path d="M6.6 6.6C4 8.2 2.4 10.5 2 12c.5 3.2 4.5 8 10 8 1.2 0 2.3-.2 3.3-.6" />
          </svg>
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  </label>}

  {isSignupMode && (
    <label className="block">
      <span data-clarity-unmask="true" className="mb-2 block text-base font-semibold text-stone-700">
        Confirm Password
      </span>

      <div className="relative">
        <input data-clarity-mask="true"
          type={showConfirmPassword ? "text" : "password"}
          placeholder="Confirm Password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="w-full rounded-2xl border border-stone-300 px-4 py-3 pr-14"
          required
        />

        <button
          type="button"
          onClick={() =>
            setShowConfirmPassword((previous) => !previous)
          }
          className="absolute inset-y-0 right-0 flex w-14 items-center justify-center rounded-r-2xl text-stone-600 hover:bg-stone-100 hover:text-stone-900"
          aria-label={
            showConfirmPassword
              ? "Hide confirmed password"
              : "Show confirmed password"
          }
          title={
            showConfirmPassword
              ? "Hide confirmed password"
              : "Show confirmed password"
          }
        >
          {showConfirmPassword ? (
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 3l18 18" />
              <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
              <path d="M9.9 4.2A10.5 10.5 0 0 1 12 4c5.5 0 9.5 4.8 10 8-.2 1.2-.9 2.6-2 3.8" />
              <path d="M6.6 6.6C4 8.2 2.4 10.5 2 12c.5 3.2 4.5 8 10 8 1.2 0 2.3-.2 3.3-.6" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </button>
      </div>
    </label>
  )}
</div>
<Script
  src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
  async
  defer
/>

{!isSignupMode && !isBackupMode && !isForgotPasswordMode && (
  <a
    onClick={rememberEmailPrefill}
    href={`/login?mode=forgot-password&redirect=${encodeURIComponent(redirectTo)}`}
    className="mt-3 inline-block font-medium text-blue-950 underline"
  >
    Forgot password?
  </a>
)}
{isForgotPasswordMode && resetRequested && (
  <p role="status" className="mt-4 text-stone-700">
    If an account exists for that email, we’ll send you a password reset link.
  </p>
)}
<div ref={turnstileRef} className="mt-4" />
        {message && <p className="mt-4 text-base text-red-600">{message}</p>}
{isBackupMode &&
  backupMemorials.length > 1 && (
    <div className="mt-6 rounded-2xl border border-stone-200 bg-stone-50 p-5">
      <p data-clarity-unmask="true" className="text-lg font-bold text-stone-900">
        Choose a Living MyEMemorial
      </p>

      <p data-clarity-unmask="true" className="mt-2 text-base leading-7 text-stone-600">
        Your credentials match more than one Living MyEMemorial.
      </p>

      <div className="mt-4 space-y-3">
        {backupMemorials.map(
          (memorial) => (
            <button
              key={memorial.id}
              type="button"
              onClick={() =>
                openBackupMemorial(
                  memorial
                )
              }
              className="w-full rounded-xl border border-stone-300 bg-white px-5 py-4 text-left text-base font-bold text-stone-900 hover:bg-stone-100"
            >
              {memorial.fullName}
            </button>
          )
        )}
      </div>
    </div>
  )}
        <button data-clarity-unmask="true"
          type="submit"
          disabled={isSubmitting || resetRequested}
         className="mt-6 w-full rounded-full bg-blue-950 px-6 py-3 text-base font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
        >
         {isForgotPasswordMode
  ? isSubmitting ? "Sending…" : "Send reset link"
  : isSubmitting
  ? isSignupMode
    ? "Creating account..."
    : isBackupMode
      ? "Checking Backup Person Access..."
      : "Logging in..."
  : isSignupMode
    ? "Create Account"
    : isBackupMode
      ? "Continue as Backup Person"
      : "Log In"}
        </button>

        

        {isForgotPasswordMode && (
          <a href={`/login?mode=login&redirect=${encodeURIComponent(redirectTo)}`} className="mt-3 block text-center text-blue-950 underline">
            Back to sign in
          </a>
        )}
        {!isSignupMode && !isBackupMode && !isForgotPasswordMode && (
          <a data-clarity-unmask="true" onClick={rememberEmailPrefill} href={`/login?mode=signup&redirect=${encodeURIComponent(redirectTo)}`}
            className="mt-3 block w-full text-center text-base font-medium text-stone-600 hover:text-stone-900">
            Need an account? Create one
          </a>
        )}
        {isSignupMode && (
          <a data-clarity-unmask="true"
            href={`/login?mode=login&redirect=${encodeURIComponent(redirectTo)}`}
            className="mt-3 block w-full text-center text-base font-medium text-stone-600 hover:text-stone-900"
          >
            Already have an account? Log in
          </a>
        )}
        <p data-clarity-unmask="true" className="mt-6 text-center text-base leading-6 text-stone-600">You can save your progress and return whenever you are ready.</p>
        <p data-clarity-unmask="true" className="mt-3 text-center font-serif text-base text-blue-950">Where Life’s Stories Are Told.</p>
      </form>
    </main>
  );
}

function createRecoveryClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "myememorial-password-recovery",
      },
    },
  );
}

function ResetPasswordForm() {
  const token = useRef("");
  const recoveryClient = useRef<ReturnType<typeof createRecoveryClient> | null>(null);
  const submitting = useRef(false);
  const [ready, setReady] = useState(false);
  const [invalidLink, setInvalidLink] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    token.current ||= new URLSearchParams(window.location.hash.slice(1)).get("token_hash") || "";
    if (window.location.hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    setInvalidLink(!token.current);
    setReady(true);
  }, []);

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || invalidLink || complete) return;
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    submitting.current = true;
    setBusy(true);
    try {
      if (!recoveryClient.current) {
        const client = createRecoveryClient();
        const { data, error: verificationError } = await client.auth.verifyOtp({
          token_hash: token.current,
          type: "recovery",
        });
        if (verificationError || !data.session) {
          if (!verificationError?.status || verificationError.status >= 500 || verificationError.status === 429) {
            setError("We couldn’t verify your link right now. Please try again.");
          } else {
            setInvalidLink(true);
          }
          return;
        }
        token.current = "";
        recoveryClient.current = client;
      }

      const { error: updateError } = await recoveryClient.current.auth.updateUser({ password });
      if (updateError) {
        if (updateError.status === 401 || updateError.code === "session_not_found") {
          setInvalidLink(true);
        } else {
          setError(updateError.message);
        }
        return;
      }
      recoveryClient.current = null;
      setPassword("");
      setConfirmPassword("");
      setComplete(true);
    } catch {
      setError("We couldn’t update your password. Please try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <main data-clarity-mask="true" className="flex min-h-screen items-center justify-center bg-stone-100 px-4">
      <section className="w-full max-w-md space-y-4 rounded-3xl bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-blue-950">Reset your MyEMemorial password</h1>
        {complete ? (
          <p role="status">
            Your password was updated. <a className="underline" href="/login?mode=login">Sign in to My Memorials</a>.
          </p>
        ) : invalidLink ? (
          <p role="alert">
            This link is invalid or has expired. <a className="underline" href="/login?mode=forgot-password">Request a new reset link</a>.
          </p>
        ) : ready ? (
          <form onSubmit={updatePassword} className="space-y-4">
            <label className="block">
              New password
              <input type="password" autoComplete="new-password" minLength={6} required value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-4 py-3" />
            </label>
            <label className="block">
              Confirm new password
              <input type="password" autoComplete="new-password" minLength={6} required value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-4 py-3" />
            </label>
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <button disabled={busy} className="w-full rounded-full bg-blue-950 px-6 py-3 font-semibold text-white disabled:opacity-60">
              {busy ? "Updating…" : "Update password"}
            </button>
          </form>
        ) : null}
      </section>
    </main>
  );
}

function LoginScreen() {
  return useSearchParams().get("mode") === "reset-password" ? <ResetPasswordForm /> : <LoginContent />;
}

export default function LoginClient() {
  return (
    <Suspense fallback={null}>
      <LoginScreen />
    </Suspense>
  );
}