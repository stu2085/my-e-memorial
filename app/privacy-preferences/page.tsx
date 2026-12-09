"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Preference = "granted" | "denied" | "unset";

function readPreference(name: string): Preference {
  const matches = document.cookie
    .split(";")
    .map(value => value.trim())
    .filter(value => value.startsWith(name + "="));

  if (matches.length !== 1) return "unset";
  if (matches[0] === name + "=granted") return "granted";
  if (matches[0] === name + "=denied") return "denied";
  return "unset";
}

function savePreference(
  name: string,
  value: "granted" | "denied"
) {
  document.cookie =
    name + "=" + value +
    "; Path=/; Max-Age=15552000; SameSite=Lax" +
    (location.protocol === "https:" ? "; Secure" : "");
}

function clearPendingTrackingRecords() {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    try {
      const storage = window[name];

      for (let i = storage.length - 1; i >= 0; i--) {
        const key = storage.key(i);

        if (key?.startsWith("myememorial:pending-purchase:")) {
          storage.removeItem(key);
        }
      }
    } catch {
      // Browser storage may be unavailable.
    }
  }
}

export default function PrivacyPreferencesPage() {
  const [analytics, setAnalytics] =
    useState<Preference>("unset");

  const [advertising, setAdvertising] =
    useState<Preference>("unset");

  const [message, setMessage] = useState("");

  useEffect(() => {
    setAnalytics(readPreference("myem_analytics"));
    setAdvertising(readPreference("myem_advertising"));
  }, []);

  function update(
    name: string,
    value: "granted" | "denied"
  ) {
    savePreference(name, value);

    if (readPreference(name) !== value) {
      setMessage("Your preference could not be saved.");
      return;
    }

    if (name === "myem_analytics") {
      setAnalytics(value);
    } else {
      setAdvertising(value);
    }

    clearPendingTrackingRecords();

    window.__myemTrackingPreferences = {
      analytics: false,
      advertising: false
    };

    try {
      localStorage.setItem(
        "myememorial:privacy-changed",
        String(Date.now())
      );
    } catch {
      // Browser storage may be unavailable.
    }

    setMessage("Your preference has been saved.");
    window.location.reload();
  }

  const groups = [
    {
      name: "myem_analytics",
      title: "Website Analytics",
      description:
        "Helps us understand how visitors use MyEMemorial and improve the website. Includes Google Analytics and Microsoft Clarity.",
      value: analytics
    },
    {
      name: "myem_advertising",
      title: "Advertising Measurement",
      description:
        "Helps us evaluate advertising campaigns. Includes Google Ads, Microsoft Ads and Meta Pixel.",
      value: advertising
    }
  ];

  return (
    <main className="min-h-screen bg-stone-100 px-4 py-10">
      <div className="mx-auto max-w-3xl rounded-3xl bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-bold text-stone-900">
          Privacy Preferences
        </h1>

        <p className="mt-4 text-stone-700">
          Manage your optional analytics and advertising
          preferences. Essential website functions, account
          access, memorial creation and payments remain available
          regardless of your choices.
        </p>

        {groups.map(group => (
          <section
            key={group.name}
            className="mt-6 rounded-xl border border-stone-200 p-5"
          >
            <h2 className="text-xl font-semibold">
              {group.title}
            </h2>

            <p className="mt-2 text-stone-700">
              {group.description}
            </p>

            <p className="mt-3 font-medium">
              Preference: {
                group.value === "granted" ? "Allowed" :
                group.value === "denied" ? "Declined" :
                "Not selected"
              }
            </p>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                aria-pressed={group.value === "granted"}
                onClick={() => update(group.name, "granted")}
                className="rounded-lg border border-stone-400 px-5 py-2 hover:bg-stone-100"
              >
                Allow
              </button>

              <button
                type="button"
                aria-pressed={group.value === "denied"}
                onClick={() => update(group.name, "denied")}
                className="rounded-lg border border-stone-400 px-5 py-2 hover:bg-stone-100"
              >
                Decline
              </button>
            </div>
          </section>
        ))}

        <p role="status" className="mt-4 text-stone-700">
          {message}
        </p>

        <p className="mt-4 text-sm text-stone-600">
          Preferences are saved in this browser. This page
          will reload after you change a preference.
          You may return at any time to change your choices.
        </p>

        <Link
          href="/privacy"
          className="mt-6 inline-block text-blue-900 underline"
        >
          Read our Privacy Policy
        </Link>
      </div>
    </main>
  );
}
