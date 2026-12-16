import { confirmPurchase } from "../../../lib/confirm-purchase";
import { randomUUID } from "node:crypto";
import { checkoutGa4Metadata } from "../../../lib/ga4-server-config";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import {
  PREMIUM_VIDEO_PACK_PRICE_CENTS,
  PREMIUM_VIDEO_PACK_TYPE,
} from "../../../lib/premium-video-pack";

const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || "",
);
const checkoutTable = "premium_video_pack_checkouts";

async function checkEligibility(request: Request, memorialId: number) {
  if (process.env.NEXT_PUBLIC_PREMIUM_VIDEO_PACK_ENABLED !== "true") {
    return NextResponse.json({ error: "This add-on is unavailable." }, { status: 404 });
  }
  if (!Number.isSafeInteger(memorialId) || memorialId <= 0) {
    return NextResponse.json({ error: "Invalid memorial." }, { status: 400 });
  }
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const { data: { user }, error: authError } = await admin.auth.getUser(token);
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  const { data: memorial, error } = await admin.from("memorials")
    .select("plan, payment_status")
    .eq("id", memorialId)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (memorial?.plan !== "premium" || memorial.payment_status !== "paid") {
    return NextResponse.json({ error: "This add-on is available to paid Premium memorial owners." }, { status: 403 });
  }
  return null;
}

function checkoutFailure(error: unknown) {
  console.error("PREMIUM VIDEO PACK CHECKOUT ERROR:", error);
  return NextResponse.json({ error: "Could not open the video add-on. Please try again." }, { status: 500 });
}

export async function GET(request: Request) {
  try {
    const memorialId = Number(new URL(request.url).searchParams.get("memorialId"));
    const denied = await checkEligibility(request, memorialId);
    if (denied) return denied;

    const { data, error } = await admin.from(checkoutTable)
      .select("fulfilled_at").eq("memorial_id", memorialId).maybeSingle();
    if (error) throw error;
    return NextResponse.json({ purchased: Boolean(data?.fulfilled_at) });
  } catch (error) {
    return checkoutFailure(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const memorialId = Number(body.memorialId);
    const denied = await checkEligibility(request, memorialId);
    if (denied) return denied;

    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error("Stripe is not configured.");
    if (process.env.VERCEL_ENV === "preview" && !/^(sk|rk)_test_/.test(key)) {
      throw new Error("Preview video pack checkout requires Stripe test mode.");
    }
    const stripe = new Stripe(key, { apiVersion: "2026-04-22.dahlia" });
    const confirmation = confirmPurchase(body,{
      item:"Premium Video Memories · 30 extra minutes", cents:PREMIUM_VIDEO_PACK_PRICE_CENTS, taxable:true,
    },String(memorialId));
    if (confirmation instanceof Response) return confirmation;
    // The reservation starts immediately after confirmation. Reuse that time
    // on retries so the Stripe idempotency payload stays identical.
    const lifetime = 23 * 60 * 60;
    const expiresAt = Math.floor(Date.parse(confirmation.accepted_at) / 1000) + lifetime;
    const site = process.env.NEXT_PUBLIC_SITE_URL || "https://www.myememorial.com";
    const returnUrl = new URL("/create", site);
    returnUrl.searchParams.set("edit", String(memorialId));

    const { error: reserveError } = await admin.from(checkoutTable).upsert(
      { memorial_id: memorialId, expires_at: expiresAt },
      { onConflict: "memorial_id", ignoreDuplicates: true },
    );
    if (reserveError) throw reserveError;

    const { data: checkout, error } = await admin.from(checkoutTable)
      .select("attempt_id, expires_at, stripe_session_id, fulfilled_at")
      .eq("memorial_id", memorialId).single();
    if (error) throw error;
    if (checkout.fulfilled_at) {
      return NextResponse.json({ error: "This memorial already has the 30-minute add-on." }, { status: 409 });
    }

    if (checkout.stripe_session_id) {
      const session = await stripe.checkout.sessions.retrieve(checkout.stripe_session_id);
      if (session.status === "open" && session.url) return NextResponse.json({ url: session.url });
      if (session.status !== "expired") {
        return NextResponse.json({ error: "Your payment is being confirmed. Refresh shortly to see the added time." }, { status: 409 });
      }
      const { data: replacement, error: replaceError } = await admin.from(checkoutTable)
        .update({ attempt_id: randomUUID(), expires_at: expiresAt, stripe_session_id: null })
        .eq("memorial_id", memorialId)
        .eq("attempt_id", checkout.attempt_id)
        .is("fulfilled_at", null)
        .select("attempt_id, expires_at").maybeSingle();
      if (replaceError) throw replaceError;
      if (!replacement) {
        return NextResponse.json({ error: "Please try opening checkout again." }, { status: 409 });
      }
      checkout.attempt_id = replacement.attempt_id;
      checkout.expires_at = replacement.expires_at;
    }

    if (checkout.expires_at <= Math.floor(Date.now() / 1000) + 30 * 60) {
      return NextResponse.json({ error: "Checkout could not be recovered. Please contact MyEMemorial support." }, { status: 409 });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      automatic_tax: { enabled: true },
      expires_at: checkout.expires_at,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: PREMIUM_VIDEO_PACK_PRICE_CENTS,
          product_data: { name: "Premium Video Memories · 30 Extra Minutes" },
        },
      }],
      metadata: {
        ...confirmation,
        accepted_at: new Date((checkout.expires_at - lifetime) * 1000).toISOString(),
        checkoutType: PREMIUM_VIDEO_PACK_TYPE,
        memorialId: String(memorialId),
        attemptId: checkout.attempt_id,
      },
      success_url: `${returnUrl.href}&video_pack=complete`,
      cancel_url: `${returnUrl.href}&video_pack=cancelled`,
    }, { idempotencyKey: `premium-video-pack:${checkout.attempt_id}` });

    const { data: saved, error: saveError } = await admin.from(checkoutTable)
      .update({ stripe_session_id: session.id })
      .eq("memorial_id", memorialId)
      .eq("attempt_id", checkout.attempt_id)
      .select("stripe_session_id").single();
    if (saveError || !saved || !session.url) {
      throw saveError || new Error("Could not save the Stripe checkout session.");
    }
    // Attach analytics separately to preserve checkout idempotency.
    try {
      const analytics = checkoutGa4Metadata(request, body.ga4Context);
      if (
        session.livemode &&
        session.status === "open" &&
        session.metadata?.ga4_owner !== "server" &&
        analytics.ga4_owner === "server"
      ) {
        await stripe.checkout.sessions.update(
          session.id,
          { metadata: analytics },
          { timeout: 1500, maxNetworkRetries: 0 }
        );
      }
    } catch {
      // Analytics must never prevent checkout.
    }

    return NextResponse.json({ url: session.url });
  } catch (error) {
    return checkoutFailure(error);
  }
}
