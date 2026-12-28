"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { readPreference, savePrivacyChoices } from "../../lib/browser-privacy-preferences";
import { useTrackingDecision } from "../components/useTrackingDecision";

function subscribe(refresh: () => void) {
  window.addEventListener("myem:privacy-changed", refresh);
  window.addEventListener("storage", refresh);
  window.addEventListener("focus", refresh);
  return () => {
    window.removeEventListener("myem:privacy-changed", refresh);
    window.removeEventListener("storage", refresh);
    window.removeEventListener("focus", refresh);
  };
}

export default function PrivacyPreferencesPage() {
  const [message, setMessage] = useState("");
  const { decision, pending } = useTrackingDecision();
  const analytics = useSyncExternalStore(
    subscribe,
    () => readPreference("myem_analytics"),
    () => "unset" as const
  );

  function update(value: "granted" | "denied") {
    // An explicit choice is preserved. Advertising is paused regardless of old choices.
    if (!savePrivacyChoices({ myem_analytics: value })) {
      setMessage("Your preference could not be saved. Please try again.");
      return;
    }
    window.location.reload();
  }

  const status = pending ? "Checking your settings…" :
    !decision ? "Unable to verify current settings" :
    decision.privacySignal ? "Disabled by your browser privacy signal" :
    decision.analytics
      ? analytics === "granted" ? "Allowed by your choice" : "Enabled by default in your region"
      : analytics === "denied" ? "Declined" : "Disabled";

  return (
    <main className="min-h-screen bg-stone-100 px-4 py-10">
      <div className="mx-auto max-w-3xl rounded-3xl bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-bold text-stone-900">Privacy Preferences</h1>
        <p className="mt-4 text-stone-700">
          Essential website functions, account access, memorial creation and payments
          remain available regardless of your analytics choice.
        </p>
        <section className="mt-6 rounded-xl border border-stone-200 p-5">
          <h2 className="text-xl font-semibold">Website Analytics</h2>
          <p className="mt-2 text-stone-700">
            Google Analytics helps us measure visits and improve MyEMemorial.
            Where permitted, basic analytics may be enabled by default. You can
            decline it at any time. Elsewhere, analytics requires your permission.
          </p>
          <p className="mt-3 font-medium" role="status">Analytics: {status}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" aria-pressed={analytics === "granted"}
              onClick={() => update("granted")}
              className="rounded-lg border border-stone-400 px-5 py-2 hover:bg-stone-100">
              Allow analytics
            </button>
            <button type="button" aria-pressed={analytics === "denied"}
              onClick={() => update("denied")}
              className="rounded-lg border border-stone-400 px-5 py-2 hover:bg-stone-100">
              Decline analytics
            </button>
          </div>
          {message && <p role="alert" className="mt-4 text-red-700">{message}</p>}
        </section>
        <section className="mt-6 rounded-xl border border-stone-200 p-5">
          <h2 className="text-xl font-semibold">Advertising Measurement</h2>
          <p className="mt-2 text-stone-700">Disabled. We have paused optional advertising trackers.</p>
        </section>
        <p className="mt-4 text-sm text-stone-600">
          Your choices are stored in this browser. Recognized browser privacy
          signals override your preferences. You may return at any time to
          change your choice.
        </p>
        <Link href="/privacy" className="mt-6 inline-block text-blue-900 underline">
          Read our Privacy Policy
        </Link>
      </div>
    </main>
  );
}
