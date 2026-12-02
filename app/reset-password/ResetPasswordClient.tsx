"use client";

import { createClient } from "@supabase/supabase-js";
import { type FormEvent, useEffect, useRef, useState } from "react";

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

export default function ResetPasswordClient() {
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
