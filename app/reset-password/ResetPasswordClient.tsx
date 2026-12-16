"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";

const INVALID_LINK = "This password reset link is invalid or has expired. Return to member login and request a new one.";

async function establishRecoverySession() {
  const url = new URL(window.location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const tokenHash = url.searchParams.get("token_hash") || fragment.get("token_hash");

  if (tokenHash) {
    window.history.replaceState(window.history.state, "", url.pathname);
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: "recovery",
    });
    return !error && Boolean(data.session);
  }

  const accessToken = fragment.get("access_token");
  if (fragment.get("type") !== "recovery" || !accessToken) return false;

  // Supabase automatically processes implicit-flow links during initialization.
  const { data, error } = await supabase.auth.getSession();
  return !error && data.session?.access_token === accessToken;
}

export default function ResetPasswordClient() {
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const [recoveryState, setRecoveryState] = useState<"checking" | "ready" | "invalid">("checking");
  const recoveryRequest = useRef<Promise<boolean> | null>(null);
  const giftRecoveryId = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!recoveryRequest.current) {
      const url = new URL(window.location.href);
      const recoveryId = url.searchParams.get("recovery_id");

      if (
        recoveryId &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(recoveryId)
      ) {
        giftRecoveryId.current = recoveryId;
      }
    }

    recoveryRequest.current ??= establishRecoverySession().catch(() => false);
    void recoveryRequest.current.then((ready) => {
      if (active) setRecoveryState(ready ? "ready" : "invalid");
    });
    return () => { active = false; };
  }, []);

  async function handleResetPassword() {
    if (recoveryState !== "ready" || saving) return;
    setMessage("");

    if (!password || !confirmPassword) {
      setMessage("Please enter and confirm your new password.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    setSaving(true);

    const { error } = await supabase.auth.updateUser({
      password,
    });

    setSaving(false);

    if (error) {
      if (error.name === "AuthSessionMissingError") {
        setRecoveryState("invalid");
        return;
      }
      setMessage(error.message);
      return;
    }

    let returnPath = "/login";

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.access_token && giftRecoveryId.current) {
        const response = await fetch(
          "/api/gift-password-recovery",
          {
            method: "PUT",
            headers: {
              Authorization: `Bearer ${session.access_token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              requestId: giftRecoveryId.current,
            }),
          }
        );

        if (response.ok) {
          const result = await response.json();

          if (
            typeof result.returnPath === "string" &&
            /^\/gift\/claim\/[A-Za-z0-9_-]{1,256}$/.test(
              result.returnPath
            )
          ) {
            returnPath = result.returnPath;
          }
        }
      }
    } catch {
      // Preserve normal password recovery if unavailable.
    }

    setMessage("Password updated successfully. Continuing...");

    setTimeout(() => {
      router.push(returnPath);
    }, 1200);
  }

  return (
    <main className="min-h-screen bg-stone-100 px-4 py-12">
      <section className="mx-auto max-w-md rounded-3xl bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-bold text-stone-900">
          Reset Password
        </h1>

        <p className="mt-3 text-sm text-stone-600">
          {recoveryState === "checking"
            ? "Checking your password reset linkâ€¦"
            : recoveryState === "invalid"
              ? INVALID_LINK
              : "Enter your new password below."}
        </p>

        {recoveryState === "invalid" && (
          <a href="/login?mode=login" className="mt-5 inline-block font-semibold underline">
            Return to member login
          </a>
        )}

        {recoveryState === "ready" && message && (
          <p className="mt-5 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
            {message}
          </p>
        )}

        {recoveryState === "ready" && (
          <div className="mt-6 space-y-4">
            <input
              type="password"
              placeholder="New password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-2xl border border-stone-300 px-4 py-3"
            />

            <input
              type="password"
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-2xl border border-stone-300 px-4 py-3"
            />

            <button
              type="button"
              onClick={handleResetPassword}
              disabled={saving}
              className="w-full rounded-full bg-emerald-700 px-6 py-3 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {saving ? "Updating..." : "Update Password"}
            </button>
          </div>
        )}
      </section>
    </main>
  );
}