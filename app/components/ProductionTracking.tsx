"use client";

import { useEffect, useState } from "react";
import GooglePageTracking from "./GooglePageTracking";
import { fetchTrackingDecision } from "../../lib/browser-privacy-preferences";
import Ga4NavigationTracking from "./Ga4NavigationTracking";
import PurchaseTracking from "./PurchaseTracking";
import { clearPendingPurchaseTracking } from "../../lib/purchase-tracking";
import CheckoutAnalyticsContext from "./CheckoutAnalyticsContext";
import { isProductionTrackingAllowed } from "../../lib/tracking-environment";

export default function ProductionTracking() {
  const [preferences, setPreferences] = useState<{
    analytics: boolean;
    advertising: boolean;
  } | null>(null);

  useEffect(() => {
    if (!isProductionTrackingAllowed()) return;

    const controller = new AbortController();

    function preferenceSignature() {
      return document.cookie
        .split(";")
        .map(value => value.trim())
        .filter(value =>
          value.startsWith("myem_analytics=") ||
          value.startsWith("myem_advertising=")
        )
        .sort()
        .join(";");
    }

    const originalPreferences = preferenceSignature();
    let suspended = false;

    function suspendTracking() {
      if (suspended) return;
      suspended = true;
      controller.abort();

      window.__myemTrackingPreferences = {
        analytics: false,
        advertising: false
      };

      const target = window as Window & {
        dataLayer?: unknown[];
        "ga-disable-G-SLX50BGDQK"?: boolean;
        fbq?: (...args: unknown[]) => void;
        uetq?: {push: (...args: unknown[]) => unknown};
      };

      target["ga-disable-G-SLX50BGDQK"] = true;
      clearPendingPurchaseTracking();

      try {
        function command(..._args: unknown[]) {
          target.dataLayer?.push(arguments);
        }

        command("consent", "update", {
          analytics_storage: "denied",
          ad_storage: "denied",
          ad_user_data: "denied",
          ad_personalization: "denied"
        });
      } catch {}

      try {
        target.fbq?.("consent", "revoke");
      } catch {}

      try {
        target.uetq?.push("consent", "update", {
          ad_storage: "denied"
        });
      } catch {}

      setPreferences({
        analytics: false,
        advertising: false
      });
    }

    function checkPreferences() {
      if (preferenceSignature() !== originalPreferences) {
        suspendTracking();
      }
    }

    function onStorage(event: StorageEvent) {
      if (event.key === "myememorial:privacy-changed") {
        suspendTracking();
      }
    }

    window.addEventListener("storage", onStorage);
    window.addEventListener("myem:privacy-changed", suspendTracking);
    window.addEventListener("focus", checkPreferences);
    document.addEventListener(
      "visibilitychange",
      checkPreferences
    );

    const preferenceTimer = window.setInterval(
      checkPreferences,
      1000
    );

    async function initialize() {
      try {
        const result = await fetchTrackingDecision(controller.signal);
        if (!result || controller.signal.aborted) return;

        const analytics = result.analytics;
        const advertising = false;

        const google = window as Window & {
          dataLayer?: unknown[];
          "ga-disable-G-SLX50BGDQK"?: boolean;
        };

        google["ga-disable-G-SLX50BGDQK"] = !analytics;
        google.dataLayer = google.dataLayer || [];

        function command(..._args: unknown[]) {
          google.dataLayer!.push(arguments);
        }

        command("consent", "update", {
          analytics_storage: analytics ? "granted" : "denied",
          ad_storage: "denied",
          ad_user_data: "denied",
          ad_personalization: "denied"
        });

        window.__myemTrackingPreferences = {
          analytics,
          advertising
        };

        setPreferences({analytics, advertising});
      } catch {
        // Optional tracking remains disabled if preferences
        // cannot be determined. Website functions continue.
      }
    }

    void initialize();

    return () => {
      controller.abort();
      window.clearInterval(preferenceTimer);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("myem:privacy-changed", suspendTracking);
      window.removeEventListener("focus", checkPreferences);
      document.removeEventListener(
        "visibilitychange",
        checkPreferences
      );
    };
  }, []);

  if (!preferences) return null;
  return (
    <>
      {preferences.analytics && (
        <>
          <Ga4NavigationTracking />
          <GooglePageTracking analytics={true} />
        </>
      )}
      <PurchaseTracking />
      {preferences.analytics && <CheckoutAnalyticsContext />}
    </>
  );
}
