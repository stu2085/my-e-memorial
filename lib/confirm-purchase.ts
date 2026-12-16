import { createHmac, timingSafeEqual } from "node:crypto";
import { SALE_VERSION, type PurchaseSummary } from "./purchase-policy";

// Sign the server-calculated offer. The client can accept it, never set the price.
// The first POST is read-only. No personal details appear in the returned offer.
export function confirmPurchase(body: Record<string, unknown>, summary: PurchaseSummary, target: string) {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) throw new Error("Checkout is unavailable.");
  const sign = (issued: number) => createHmac("sha256", secret)
    .update(JSON.stringify(["MyEMemorial checkout", SALE_VERSION, summary, target, issued]))
    .digest("hex");
  const acceptance = body.purchaseAcceptance as {
    issued?: number; signature?: string; accepted?: boolean; version?: string;
  } | undefined;
  const now = Date.now();
  const issued = acceptance?.issued;
  if (typeof issued !== "number" || !Number.isSafeInteger(issued) || issued > now ||
      now - issued > 30 * 60_000 || acceptance?.version !== SALE_VERSION ||
      acceptance.accepted !== true || typeof acceptance.signature !== "string" ||
      !/^[a-f0-9]{64}$/.test(acceptance.signature) ||
      !timingSafeEqual(Buffer.from(sign(issued)),Buffer.from(acceptance.signature))) {
    return Response.json({
      error: "Review the current purchase details before continuing to payment.",
      summary, version: SALE_VERSION, issued: now, signature: sign(now),
    }, {status:428,headers:{"Cache-Control":"no-store"}});
  }
  return {
    refund_policy_version: SALE_VERSION,
    final_sale_accepted: "yes",
    confirmed_item: summary.item,
    confirmed_cents: String(summary.cents),
    accepted_at: new Date(now).toISOString(),
  };
}
