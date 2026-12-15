import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!process.env.CRON_SECRET ||
      req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET)
    return new Response(null, { status: 401 });
  if (process.env.VERCEL_ENV !== "production")
    return new Response(null, { status: 403 });
  if (!process.env.STRIPE_SECRET_KEY)
    return Response.json({ error: "Stripe configuration missing" }, { status: 500 });

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { timeout: 5000, maxNetworkRetries: 0 });
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const cutoff = new Date(Date.now() - 7 * 86400000).toISOString();
  const { data, error } = await db.from("memorial_gifts")
    .select("id,stripe_checkout_session_id")
    .eq("status", "pending_payment")
    .is("purchased_at", null)
    .is("stripe_payment_intent_id", null)
    .is("memorial_id", null)
    .not("stripe_checkout_session_id", "is", null)
    .lte("created_at", cutoff)
    .order("created_at").order("id").limit(100);
  if (error) return Response.json({ error: "Cannot read gift queue" }, { status: 500 });

  let deleted = 0, retained = 0, failed = 0;
  const started = Date.now();
  for (const gift of data) {
    if (Date.now() - started > 40000) break;
    try {
      const session = await stripe.checkout.sessions.retrieve(gift.stripe_checkout_session_id, { expand: ["payment_intent"] });
      const intent = session.payment_intent;
      if (session.status !== "expired" || session.payment_status !== "unpaid" ||
          session.mode !== "payment" ||
          (intent !== null && (typeof intent === "string" || intent.status !== "canceled" || intent.amount_received !== 0))) {
        retained++;
        continue;
      }
      const result = await db.from("memorial_gifts").delete()
        .eq("id", gift.id)
        .eq("stripe_checkout_session_id", gift.stripe_checkout_session_id)
        .eq("status", "pending_payment")
        .is("purchased_at", null)
        .is("stripe_payment_intent_id", null)
        .is("memorial_id", null)
        .lte("created_at", cutoff)
        .select("id");
      if (result.error) throw result.error;
      if (result.data.length === 1) deleted++;
      else retained++;
    } catch {
      failed++;
    }
  }
  const checked = deleted + retained + failed;
  const summary = { checked, deleted, retained, failed, deferred: data.length - checked };
  console.info("Gift checkout cleanup", summary);
  return Response.json(summary, { status: failed ? 500 : 200 });
}
