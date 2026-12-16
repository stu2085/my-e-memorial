import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";

const prices: Record<string, number> = {
  "free:basic": 4995, "free:plus": 6995, "free:premium": 8995,
  "basic:plus": 2000, "basic:premium": 4000, "plus:premium": 2000,
};

// Never trust the Checkout paid flag alone after a refund.
export async function syncUpgrade(db: SupabaseClient, stripe: Stripe,
  session: Stripe.Checkout.Session, owner: string | null) {
  const meta = session.metadata;
  const id = Number(meta?.memorialId);
  const intent = typeof session.payment_intent === "string"
    ? session.payment_intent : session.payment_intent?.id;
  if (!intent || !Number.isSafeInteger(id) || id <= 0 || meta?.checkoutType !== "upgrade" ||
      !meta.toPlan || meta.plan !== meta.toPlan || session.payment_status !== "paid" ||
      session.currency !== "usd" || !session.amount_total ||
      prices[meta.fromPlan + ":" + meta.toPlan] !== session.amount_subtotal) {
    throw new Error("Invalid upgrade checkout");
  }
  const payment = await stripe.paymentIntents.retrieve(intent, { expand: ["latest_charge"] });
  const charge = payment.latest_charge;
  if (payment.status !== "succeeded" || !charge || typeof charge === "string" ||
      charge.status !== "succeeded" || charge.amount_captured !== session.amount_total ||
      charge.currency !== "usd" || !Number.isInteger(charge.amount_refunded) ||
      (charge.refunded && charge.amount_refunded !== charge.amount_captured)) {
    throw new Error("Unable to verify upgrade charge");
  }
  if (!owner && !charge.amount_refunded) throw new Error("No refund found");
  const { data, error } = await db.rpc("sync_memorial_upgrade", {
    p_intent: intent, p_checkout: session.id, p_id: id, p_original: meta.fromPlan,
    p_plan: meta.toPlan, p_paid: session.amount_total, p_refunded: charge.amount_refunded,
    p_created: new Date(session.created * 1000).toISOString(), p_owner: owner,
  });
  if (error) throw error;
  return data as "applied" | "existing" | "changed" | "refunded";
}

// Also works for upgrades made before the payment ledger existed.
export async function importUpgradeRefund(db: SupabaseClient, stripe: Stripe, intent: string) {
  const { data } = await stripe.checkout.sessions.list({ payment_intent: intent, limit: 1 });
  const session = data[0];
  if (session?.metadata?.checkoutType !== "upgrade") return false;
  return (await syncUpgrade(db, stripe, session, null)) === "refunded";
}
