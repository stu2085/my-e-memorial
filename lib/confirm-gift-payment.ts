import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";

// The caller has verified the paid session, gift ID, plan, currency and amount.
export async function confirmGiftPayment(
  db: SupabaseClient,
  stripe: Stripe,
  giftId: string,
  session: Stripe.Checkout.Session,
): Promise<"activated" | "refunded" | "already_processed"> {
  const intentId = typeof session.payment_intent === "string"
    ? session.payment_intent : session.payment_intent?.id;
  if (!intentId || !session.amount_total) throw new Error("Missing gift payment details");
  const now = new Date().toISOString();

  // Link first, without making the gift redeemable. A concurrent refund can
  // now find the row and the conditional activation below cannot undo it.
  const { data: linked, error: linkError } = await db
    .from("memorial_gifts")
    .update({
      stripe_payment_intent_id: intentId,
      amount_paid: session.amount_total,
      purchased_at: now,
    })
    .eq("id", giftId)
    .eq("stripe_checkout_session_id", session.id)
    .eq("status", "pending_payment")
    .select("id")
    .maybeSingle();
  if (linkError) throw linkError;
  if (!linked) return "already_processed";

  // Refund notifications that arrived before linking may already have been
  // acknowledged. Read current Stripe state even on a retried payment event.
  const intent = await stripe.paymentIntents.retrieve(intentId, {
    expand: ["latest_charge"],
  });
  const charge = intent.latest_charge;
  if (intent.status !== "succeeded" || !charge || typeof charge === "string" ||
      charge.status !== "succeeded" || charge.amount_captured !== session.amount_total ||
      charge.currency !== session.currency || !Number.isInteger(charge.amount_refunded) ||
      charge.amount_refunded < 0 || (charge.refunded && !charge.amount_refunded)) {
    throw new Error("Cannot confirm gift charge");
  }

  if (charge.amount_refunded > 0) {
    const full = charge.refunded || charge.amount_refunded >= charge.amount_captured;
    const { error } = await db.rpc("record_gift_refund", {
      p_payment_intent: intentId,
      p_amount_refunded: charge.amount_refunded,
      p_full_refund: full,
      p_refunded_at: new Date().toISOString(),
    });
    if (error) throw error;
    if (full) return "refunded";
  }

  const { data, error } = await db
    .from("memorial_gifts")
    .update({ status: "purchased", delivery_retry_at: now, expires_at: null })
    .eq("id", giftId)
    .eq("stripe_checkout_session_id", session.id)
    .eq("stripe_payment_intent_id", intentId)
    .eq("status", "pending_payment")
    .select("id")
    .maybeSingle();
  if (error) throw error;
  return data ? "activated" : "already_processed";
}
