"use client";

import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { GA4_MEASUREMENT_ID } from "../../lib/ga4-purchase";
import { hasSearchTerms, pageFields } from "../../lib/ga4-page";

type GoogleWindow = Window & {
  gtag?: (...args: unknown[]) => void;
  dataLayer?: unknown[];
};

export default function GooglePageTracking({ analytics }: { analytics: boolean }) {
  const pathname = usePathname();
  const previous = useRef<string | null>(null);

  useLayoutEffect(() => {
    if (!pathname || previous.current === pathname) return;
    const first = previous.current === null;
    if (first && hasSearchTerms(window.location.search)) return;
    const target = window as GoogleWindow;
    target.dataLayer ??= [];
    target.gtag ??= function () {
      // gtag consumes Arguments objects, not arrays.
      // eslint-disable-next-line prefer-rest-params
      target.dataLayer!.push(arguments);
    };
    const { origin } = window.location;
    const fields = pageFields(origin, pathname,
      previous.current ? origin + previous.current : document.referrer);
    previous.current = pathname;
    if (first) target.gtag("js", new Date());
    target.gtag("config", GA4_MEASUREMENT_ID, {
      ...fields,
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      ...(!first && { update: true })
    });
    if (analytics) {
      target.gtag("event", "page_view", { ...fields, send_to: GA4_MEASUREMENT_ID });
    }

    // Queue the sanitized configuration before loading any Google code.
    if (first && !document.getElementById("_next-ga")) {
      const script = document.createElement("script");
      script.id = "_next-ga";
      script.async = true;
      script.referrerPolicy = "no-referrer";
      script.src = "https://www.googletagmanager.com/gtag/js?id=" + GA4_MEASUREMENT_ID;
      document.head.appendChild(script);
    }
  }, [pathname, analytics]);

  return null;
}
