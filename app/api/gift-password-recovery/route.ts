import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;
const RECOVERY_WINDOW = 60 * 60 * 1000;
const REQUEST_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function reply(data: object, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

// Record a pending gift recovery request.
export async function POST(request: Request) {
  try {
    const { email, token } = await request.json();
    const requestId = crypto.randomUUID();

    if (
      typeof email !== "string" ||
      email.length > 254 ||
      typeof token !== "string" ||
      !TOKEN_PATTERN.test(token)
    ) {
      return reply({ success: true });
    }

    const { error } = await db.rpc(
      "record_gift_password_recovery",
      {
        p_email: email.trim().toLowerCase(),
        p_token: token,
        p_request_id: requestId,
      }
    );

    if (error) {
      console.error("Gift recovery registration failed");
    }

    // Return an opaque identifier without disclosing account existence.
    return reply({ success: true, requestId });
  } catch {
    return reply({ success: true });
  }
}

// Restore recovery information for a verified account.
export async function PUT(request: Request) {
  try {
    const authorization =
      request.headers.get("authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return reply({ returnPath: null }, 401);
    }

    const {
      data: { user },
      error: authError,
    } = await db.auth.getUser(
      authorization.slice(7)
    );

    if (authError || !user?.email) {
      return reply({ returnPath: null }, 401);
    }

    const { requestId } = await request.json();

    if (
      typeof requestId !== "string" ||
      !REQUEST_ID_PATTERN.test(requestId)
    ) {
      return reply({ returnPath: null });
    }

    const cutoff = new Date(
      Date.now() - RECOVERY_WINDOW
    ).toISOString();

    const { data: pending, error: pendingError } =
      await db
        .from("gift_password_recovery")
        .select("gift_id, requested_at")
        .eq("user_id", user.id)
        .eq("request_id", requestId)
        .gte("requested_at", cutoff)
        .maybeSingle();

    if (pendingError || !pending) {
      return reply({ returnPath: null });
    }

    const { data: gift, error: giftError } =
      await db
        .from("memorial_gifts")
        .select(
          "id, claim_token, recipient_email, status, claimed_by, claimed_at, refunded_at, memorial_id, entitlement_used_at, expires_at, delivery_at, plan"
        )
        .eq("id", pending.gift_id)
        .maybeSingle();

    const now = Date.now();

    if (
      giftError ||
      !gift ||
      !gift.claim_token ||
      !TOKEN_PATTERN.test(gift.claim_token) ||
      gift.recipient_email.toLowerCase() !==
        user.email.toLowerCase() ||
      gift.refunded_at ||
      gift.memorial_id !== null ||
      gift.entitlement_used_at ||
      !["basic", "plus", "premium"].includes(gift.plan) ||
      (gift.expires_at &&
        Date.parse(gift.expires_at) <= now) ||
      (gift.delivery_at &&
        Date.parse(gift.delivery_at) > now) ||
      !(
        (gift.status === "purchased" &&
          !gift.claimed_at) ||
        (gift.status === "claimed" &&
          gift.claimed_at &&
          gift.claimed_by === user.id)
      )
    ) {
      return reply({ returnPath: null });
    }

    const { data: consumed, error: deleteError } =
      await db
        .from("gift_password_recovery")
        .delete()
        .eq("user_id", user.id)
        .eq("request_id", requestId)
        .eq("gift_id", pending.gift_id)
        .eq("requested_at", pending.requested_at)
        .select("user_id")
        .maybeSingle();

    if (deleteError || !consumed) {
      return reply({ returnPath: null });
    }

    return reply({
      returnPath: `/gift/claim/${gift.claim_token}`,
    });
  } catch {
    return reply({ returnPath: null }, 500);
  }
}
