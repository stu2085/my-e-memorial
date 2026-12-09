import { isIP } from "node:net";
import {
  GA4_MEASUREMENT_ID,
  parseGa4Context,
} from "./ga4-purchase";

type CheckoutSession = {
  id: string;
  livemode: boolean;
  mode: string | null;
  amount_subtotal: number | null;
  currency: string | null;
  metadata: Record<string, string> | null;
};

function normalizeIp(value: string): string | null {
  const ip = value.trim();
  if (isIP(ip) === 4) return ip;
  if (isIP(ip) !== 6) return null;

  const canonical = new URL("http://[" + ip + "]")
    .hostname.slice(1, -1).toLowerCase();

  const mapped = canonical.match(
    /^::ffff:([0-9a-f]+):([0-9a-f]+)$/
  );

  if (mapped) {
    const high = parseInt(mapped[1], 16);
    const low = parseInt(mapped[2], 16);
    return [
      high >> 8,
      high & 255,
      low >> 8,
      low & 255
    ].join(".");
  }

  return canonical;
}

export function canReportServerCheckout(
  req: Request,
  analyticsPermitted: boolean
): boolean {
  if (process.env.VERCEL_ENV !== "production") return false;

  if (
    process.env.GA4_SERVER_CHECKOUTS_ENABLED !== "true" ||
    !process.env.GA4_API_SECRET ||
    !analyticsPermitted
  ) return false;

  const url = new URL(req.url);

  if (
    url.protocol !== "https:" ||
    !["myememorial.com", "www.myememorial.com"]
      .includes(url.hostname)
  ) return false;

  if (
    req.headers.get("sec-gpc") === "1" ||
    req.headers.get("dnt") === "1"
  ) return false;

  const configured = process.env.GA4_INTERNAL_IPS;
  if (!configured?.trim()) return false;

  const excluded = configured.split(",").map(normalizeIp);
  if (excluded.some(ip => ip === null)) return false;

  const visitorIp = normalizeIp(
    req.headers.get("x-vercel-forwarded-for") || ""
  );

  if (!visitorIp || excluded.includes(visitorIp)) {
    return false;
  }

  return true;
}

export function buildGa4Checkout(session: CheckoutSession) {
  if (
    !session.livemode ||
    session.mode !== "payment" ||
    !session.id.startsWith("cs_live_")
  ) return null;

  const metadata = session.metadata || {};
  const type = metadata.checkoutType || "standard";

  const standard = type === "standard";
  const freeUpgrade =
    type === "upgrade" && metadata.fromPlan === "free";

  if (!standard && !freeUpgrade) return null;

  const plan = freeUpgrade ? metadata.toPlan : metadata.plan;

  if (!["basic", "plus", "premium"].includes(plan)) {
    return null;
  }

  const memorialType = metadata.memorial_type;

  if (!["living", "departed"].includes(memorialType)) {
    return null;
  }

  const context = parseGa4Context({
    clientId: metadata.ga4_client_id,
    sessionId: metadata.ga4_session_id
  });

  if (!context?.sessionId) return null;

  const subtotal = session.amount_subtotal;

  if (
    subtotal === null ||
    !Number.isSafeInteger(subtotal) ||
    subtotal <= 0 ||
    session.currency?.toLowerCase() !== "usd"
  ) return null;

  const value = subtotal / 100;

  return {
    checkoutId: session.id,
    payload: {
      client_id: context.clientId,
      consent: {
        ad_user_data: "DENIED",
        ad_personalization: "DENIED"
      } as const,
      events: [{
        name: "begin_checkout",
        params: {
          session_id: Number(context.sessionId),
          engagement_time_msec: 1,
          plan,
          memorial_type: memorialType,
          purchase_category: "new_paid_memorial",
          currency: "USD",
          value,
          items: [{
            item_id: plan,
            item_name: plan + " MyEMemorial",
            price: value,
            quantity: 1
          }]
        }
      }]
    }
  };
}

export async function sendGa4Checkout(
  payload: NonNullable<
    ReturnType<typeof buildGa4Checkout>
  >["payload"],
  secret: string,
  send: typeof fetch = fetch
): Promise<number> {
  const url = new URL(
    "https://www.google-analytics.com/mp/collect"
  );

  url.searchParams.set(
    "measurement_id", GA4_MEASUREMENT_ID
  );

  url.searchParams.set("api_secret", secret);

  const response = await send(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000)
  });

  return response.status;
}

export async function deliverGa4Checkout(
  admin: import("@supabase/supabase-js").SupabaseClient,
  session: CheckoutSession,
  secret: string,
  send: typeof fetch = fetch
) {
  const checkout = buildGa4Checkout(session);
  if (!checkout) return "ineligible";

  const claim = await admin
    .from("ga4_checkout_deliveries")
    .insert({
      checkout_id: checkout.checkoutId,
      status: "claimed"
    });

  if (claim.error?.code === "23505") {
    return "duplicate";
  }

  if (claim.error) {
    throw new Error("Checkout analytics claim failed.");
  }

  let status = "uncertain";
  let httpStatus: number | null = null;

  try {
    httpStatus = await sendGa4Checkout(
      checkout.payload,
      secret,
      send
    );

    status = httpStatus >= 200 && httpStatus < 300
      ? "http_accepted"
      : "failed";
  } catch {
    status = "uncertain";
  }

  const result = await admin
    .from("ga4_checkout_deliveries")
    .update({
      status,
      last_http_status: httpStatus,
      updated_at: new Date().toISOString()
    })
    .eq("checkout_id", checkout.checkoutId);

  if (result.error) {
    throw new Error("Checkout analytics status update failed.");
  }

  return status;
}

export function hasCheckoutAnalyticsPermission(
  req: Request
): boolean {
  const cookies = (req.headers.get("cookie") || "")
    .split(";")
    .map(value => value.trim())
    .filter(value =>
      value.startsWith("myem_analytics=")
    );

  return cookies.length === 1 &&
    cookies[0] === "myem_analytics=granted";
}
