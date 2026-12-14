"use client";

import { useEffect } from "react";
import { isProductionTrackingAllowed } from "../../lib/tracking-environment";
import { funnelContext, trackFunnel, trackFunnelBeforeNavigation } from "../../lib/funnel-tracking";

export default function Ga4NavigationTracking() {
  useEffect(() => {
    if (!isProductionTrackingAllowed()) return;
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href]") as HTMLAnchorElement | null;
      if (!link) return;
      const destination = new URL(link.href, window.location.href);
      // Retain the existing GA4 plan-click event.
      if (destination.origin === window.location.origin && destination.pathname === "/create" &&
          ["free", "basic", "plus", "premium"].includes(destination.searchParams.get("plan") || "")) {
        trackFunnel("plan_selected", funnelContext(destination.href));
      }
      const trackingEvent = link.dataset.ga4Event;
      const entryPage = link.dataset.ga4EntryPage;

      if (
        destination.origin !== window.location.origin ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        event.button !== 0 || (link.target && link.target !== "_self") ||
        link.hasAttribute("download") ||
        (trackingEvent !== "sample_memorial_clicked" &&
         trackingEvent !== "homepage_memorial_clicked" &&
         trackingEvent !== "homepage_browse_memorials_clicked") ||
        (entryPage !== "home" && entryPage !== "memorials")
      ) return;

      // Send once before leaving the page, bypassing the link's fallback handler.
      event.preventDefault();
      event.stopImmediatePropagation();
      const navigate = () => window.location.assign(destination.href);

      const context: Record<string, string> = {
        entry_page: entryPage,
      };
      const position = link.dataset.ga4CarouselPosition;
      if (position && /^\d+$/.test(position)) {
        context.carousel_position = position;
      }
      trackFunnelBeforeNavigation(trackingEvent, context, navigate);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
    };
  }, []);
  return null;
}
