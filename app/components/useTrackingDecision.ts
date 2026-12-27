"use client";

import { useEffect, useState } from "react";
import { fetchTrackingDecision } from "../../lib/browser-privacy-preferences";
import type { TrackingDecision } from "../../lib/privacy-preferences";

// Used by the banner and preferences page. The initial pending state prevents
// a consent notice from flashing for visitors in approved default regions.
export function useTrackingDecision() {
  const [decision, setDecision] = useState<TrackingDecision | null>(null);
  const [pending, setPending] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    void fetchTrackingDecision(controller.signal).then(value => {
      if (controller.signal.aborted) return;
      setDecision(value);
      setPending(false);
    });
    return () => controller.abort();
  }, []);

  return { decision, pending };
}
