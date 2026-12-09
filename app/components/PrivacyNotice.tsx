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
      aria-label="Your Privacy Choices"
      className="fixed inset-x-0 bottom-0 z-50 max-h-[50dvh] overflow-y-auto border-t border-stone-300 bg-white px-4 py-3 shadow-xl"
    >
      <div className="mx-auto max-w-4xl">
        <h2 className="text-lg font-bold text-stone-900">
          Your Privacy Choices
        </h2>
        <p className="mt-1 text-sm font-semibold text-stone-800">
          We respect your privacy.
        </p>
        <p className="mt-1 text-sm text-stone-700">
          With your permission, we use optional analytics,
          including session recordings, and advertising
          measurement to improve MyEMemorial.
        </p>
        <p className="mt-1 text-sm text-stone-700">
          Your choices will not affect your ability to use
          our website.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => choose("granted")}
            className="flex-1 rounded-lg border border-stone-500 px-4 py-2 text-sm font-semibold hover:bg-stone-100 sm:flex-none"
          >
            Allow All
          </button>
          <button
            type="button"
            onClick={() => choose("denied")}
            className="flex-1 rounded-lg border border-stone-500 px-4 py-2 text-sm font-semibold hover:bg-stone-100 sm:flex-none"
          >
            Decline All
          </button>
          <div className="flex w-full flex-wrap gap-x-4 gap-y-2 text-sm sm:w-auto">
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
