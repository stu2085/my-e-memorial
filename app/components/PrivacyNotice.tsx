"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  readPreference,
  savePrivacyChoices
} from "../../lib/browser-privacy-preferences";

export default function PrivacyNotice() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setVisible(
      readPreference("myem_analytics") === "unset" ||
      readPreference("myem_advertising") === "unset"
    );
  }, [pathname]);

  if (!visible || pathname === "/privacy-preferences" ||
      pathname === "/privacy") return null;

  function choose(value: "granted" | "denied") {
    if (!savePrivacyChoices({
      myem_analytics: value,
      myem_advertising: value
    })) {
      setMessage("Your preferences could not be saved. Please try again.");
      return;
    }

    setVisible(false);
    window.location.reload();
  }

  return (
    <aside
      aria-label="Your Privacy Matters"
      className="fixed inset-x-2 bottom-2 z-50 mx-auto max-w-xl max-h-[50dvh] overflow-y-auto rounded-xl border border-stone-300 bg-white px-3 py-2.5 shadow-lg sm:bottom-4 sm:px-4"
    >
      <div className="mx-auto max-w-4xl">
        <h2 className="text-base font-bold text-stone-900">
          Your Privacy Matters
        </h2>
        <p className="mt-1 text-sm leading-snug text-stone-700">
          With your permission, we use analytics (including
          session recordings) and advertising measurement to
          improve MyEMemorial. You can use our website either
          way and change your choices at any time.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => choose("granted")}
            className="min-h-11 flex-1 rounded-lg border border-stone-500 px-3 py-2 text-sm font-semibold hover:bg-stone-100"
          >
            Allow All
          </button>
          <button
            type="button"
            onClick={() => choose("denied")}
            className="min-h-11 flex-1 rounded-lg border border-stone-500 px-3 py-2 text-sm font-semibold hover:bg-stone-100"
          >
            Essential Only
          </button>
          <div className="flex w-full flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
            <Link href="/privacy-preferences"
              className="text-blue-900 underline">
              Manage Preferences
            </Link>
            <Link href="/privacy"
              className="text-blue-900 underline">
              Privacy Policy
            </Link>
          </div>
        </div>
        {message && <p role="alert" className="mt-2 text-sm text-red-700">{message}</p>}
      </div>
    </aside>
  );
}
