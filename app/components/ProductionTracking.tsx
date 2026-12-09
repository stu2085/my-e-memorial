"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import { GoogleAnalytics } from "@next/third-parties/google";
import FacebookPixel from "./FacebookPixel";
import PublicClarity from "./PublicClarity";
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

      try {
        if (window.__myemClarityStarted) {
          window.clarity?.("consentv2", {
            ad_Storage: "denied",
            analytics_Storage: "denied"
          });
          window.clarity?.("stop");
          window.__myemClarityStopped = true;
        }
      } catch {}

      document.getElementById(
        "myem-public-clarity"
      )?.remove();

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
        const response = await fetch("/api/privacy-preferences", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal
        });

        if (!response.ok) return;

        const result = await response.json();

        if (
          typeof result.analytics !== "boolean" ||
          typeof result.advertising !== "boolean" ||
          controller.signal.aborted
        ) return;

        const browser = navigator as Navigator & {
          globalPrivacyControl?: boolean;
        };

        const privacySignal =
          browser.globalPrivacyControl === true ||
          browser.doNotTrack === "1";

        const analytics =
          result.analytics && !privacySignal;

        const advertising =
          result.advertising && !privacySignal;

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
          ad_storage: advertising ? "granted" : "denied",
          ad_user_data: advertising ? "granted" : "denied",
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
        {preferences.advertising && <FacebookPixel />}
{preferences.advertising && (
<Script id="microsoft-uet" strategy="afterInteractive">
  {`
    (function(w,d,t,u,o){
      w[u]=w[u]||[],o.ts=(new Date).getTime();
      var n=d.createElement(t);
      n.src="https://bat.bing.com/bat.js?ti="+o.ti+("uetq"!=u?"&q="+u:"");
      n.async=1;
      n.onload=n.onreadystatechange=function(){
        var s=this.readyState;
        s&&"loaded"!=s&&"complete"!=s||
        (o.q=w[u],w[u]=new UET(o),w[u].push("pageLoad"),
        n.onload=n.onreadystatechange=null)
      };
      var i=d.getElementsByTagName(t)[0];
      i.parentNode.insertBefore(n,i)
    })(window,document,"script","uetq",{
      ti:"97271377",
      enableAutoSpaTracking:true
    });
  `}
</Script>
)}
        {preferences.analytics && <PublicClarity />}
      {(preferences.analytics || preferences.advertising) && (
        <GoogleAnalytics gaId="G-SLX50BGDQK" />
      )}
      <PurchaseTracking />
      {preferences.analytics && <CheckoutAnalyticsContext />}
    </>
  );
}
