"use client";

import { purchaseCheckout } from "./purchaseCheckout";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import {
  PREMIUM_VIDEO_PACK_MINUTES,
  PREMIUM_VIDEO_PACK_PRICE_CENTS,
} from "../../lib/premium-video-pack";

const endpoint = "/api/premium-video-pack";
const price = (PREMIUM_VIDEO_PACK_PRICE_CENTS / 100).toFixed(2);

async function authorization() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Sign in again to continue.");
  return { Authorization: `Bearer ${session.access_token}` };
}

export default function PremiumVideoPack({
  memorialId,
  hasSelectedVideos,
  returnedFromCheckout,
}: {
  memorialId: number;
  hasSelectedVideos: boolean;
  returnedFromCheckout: boolean;
}) {
  const [purchased, setPurchased] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`${endpoint}?memorialId=${memorialId}`, {
          headers: await authorization(),
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) return;
        const result = await response.json();
        if (!controller.signal.aborted) setPurchased(result.purchased === true);
      } catch {
        // The offer requires verified eligibility.
      }
    })();
    return () => controller.abort();
  }, [memorialId]);

  async function startCheckout() {
    setBusy(true);
    setErrorMessage("");
    try {
      const response = await purchaseCheckout(endpoint, {
        method: "POST",
        headers: {
          ...await authorization(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ memorialId }),
      });
      if (!response) { setBusy(false); return; }
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error(result.error || "Could not open checkout.");
      window.location.assign(result.url);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not open checkout.");
      setBusy(false);
    }
  }

  if (purchased === null || (purchased && !returnedFromCheckout)) return null;
  if (returnedFromCheckout) {
    return (
      <p role="status" className="mt-4 text-sm text-stone-700">
        {purchased
          ? "Your 30 extra minutes were added. Refresh if your available time has not updated yet."
          : "Your payment is being confirmed. Refresh shortly to see your additional time."}
      </p>
    );
  }
  return (
    <div className="mt-4 rounded-xl border border-stone-200 px-4 py-3">
      <button
        type="button"
        disabled={busy || hasSelectedVideos}
        onClick={() => void startCheckout()}
        className="rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {busy ? "Opening checkout…" : `Add ${PREMIUM_VIDEO_PACK_MINUTES} video minutes · $${price}`}
      </button>
      <p className="mt-2 text-sm text-stone-600">
        {hasSelectedVideos ? "Save your selected videos before opening checkout." : "One-time purchase. One pack per Premium memorial."}
      </p>
      {errorMessage && <p role="alert" className="mt-2 text-sm text-red-700">{errorMessage}</p>}
    </div>
  );
}
