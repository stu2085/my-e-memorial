"use client";

import { useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  hasBrowserPrivacySignal,
  readPreference,
  savePrivacyChoices
} from "../../lib/browser-privacy-preferences";
import styles from "./PrivacyNotice.module.css";
import { useTrackingDecision } from "./useTrackingDecision";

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

function needsChoice() {
  return readPreference("myem_analytics") === "unset";
}

export default function PrivacyNotice() {
  const pathname = usePathname();
  const visible = useSyncExternalStore(subscribe, needsChoice, () => false);
  const [message, setMessage] = useState("");
  const { decision, pending } = useTrackingDecision();

  if (!visible || pending || decision?.analyticsDefaultAllowed ||
      decision?.privacySignal || hasBrowserPrivacySignal() ||
      pathname === "/privacy-preferences" || pathname === "/privacy") return null;

  function choose(value: "granted" | "denied") {
    if (!savePrivacyChoices({ myem_analytics: value })) {
      setMessage("Your preferences could not be saved. Please try again.");
      return;
    }
    window.location.reload();
  }

  return (
    <aside aria-label="Analytics cookies" className={styles.notice}>
      <div>
        <p>May we use optional analytics cookies to help improve MyEMemorial? You can decline or change your choice at any time.</p>
        <div className={styles.links}>
          <button type="button" onClick={() => choose("denied")}>Decline analytics</button>
          <span aria-hidden="true">·</span>
          <Link href="/privacy-preferences">Preferences</Link>
          <span aria-hidden="true">·</span>
          <Link href="/privacy">Privacy Policy</Link>
        </div>
        {message && <p role="alert" className="text-red-700">{message}</p>}
      </div>
      <button type="button" className={styles.accept} onClick={() => choose("granted")}>
        Allow analytics
      </button>
    </aside>
  );
}
