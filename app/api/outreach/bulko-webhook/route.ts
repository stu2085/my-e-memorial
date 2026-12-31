import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const response = (status: number) => new Response(null, { status });
export async function POST(req: Request) {
  const secret = process.env.BULKO_WEBHOOK_SECRET?.trim();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    process.env.VERCEL_ENV !== "production" ||
    !secret?.startsWith("whsec_") ||
    !url ||
    !key
  )
    return response(503);
  const parts = Object.fromEntries(
    (req.headers.get("bulko-signature") || "")
      .split(",")
      .map((p) => p.trim().split("=", 2)),
  );
  if (
    !/^\d{10}$/.test(parts.t) ||
    Math.abs(Date.now() / 1000 - Number(parts.t)) > 300 ||
    !/^[a-f0-9]{64}$/i.test(parts.v1)
  )
    return response(401);
  if (!req.body) return response(400);
  const reader = req.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 65536) {
      await reader.cancel();
      return response(413);
    }
    chunks.push(value);
  }
  const raw = Buffer.concat(chunks);
  const mac = createHmac("sha256", secret)
    .update(parts.t + ".")
    .update(raw)
    .digest();
  if (!timingSafeEqual(mac, Buffer.from(parts.v1, "hex"))) return response(401);
  let event;
  try {
    event = JSON.parse(raw.toString("utf8"));
  } catch {
    return response(400);
  }
  const data = event?.data;
  if (
    typeof event?.id !== "string" ||
    !event.id ||
    event.id.length > 200 ||
    !data ||
    typeof data !== "object"
  )
    return response(400);
  const test = data.test === true;
  if (data.test != null && typeof data.test !== "boolean") return response(400);
  if (
    !test &&
    (!["delivered", "bounced", "complained", "unsubscribed"].includes(
      event.type,
    ) ||
      !(
        data.source === "smtp" ||
        (event.type === "unsubscribed" && data.source === "link")
      ))
  )
    return response(204);
  const mid =
    typeof data.message_id === "string"
      ? data.message_id
          .trim()
          .match(
            /^<?([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})@outreach\.myememorial\.com>?$/i,
          )?.[1]
      : null;
  const recipient =
    typeof data.email === "string" && data.email.length <= 320
      ? data.email.trim()
      : null;
  // Keep only bounded SMTP codes, never raw provider response text (which may contain addresses).
  const bounceType = ["hard", "soft", "block", "expired"].includes(data.bounce_type) ? data.bounce_type as string : null;
  const smtpCode = !test && event.type === "bounced" && Number.isInteger(data.smtp_code) && data.smtp_code >= 400 && data.smtp_code <= 599
    ? String(data.smtp_code) : "";
  const enhancedCode = !test && event.type === "bounced" && typeof data.enhanced_code === "string" && /^[45]\.\d{1,3}\.\d{1,3}$/.test(data.enhanced_code)
    ? data.enhanced_code : "";
  const bounce = bounceType ? [bounceType, smtpCode, enhancedCode].filter(Boolean).join(" ") : null;
  // The existing RPC suppresses (bounce='hard' OR blocked). Preserve that exact
  // hard-bounce suppression even when the stored classification includes codes.
  const blocked = data.suppressed === true || (bounceType === "hard" && bounce !== "hard");
  try {
    const db = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await db
      .rpc("outreach_bulko_event", {
        eid: event.id,
        kind_in: test ? "test" : event.type,
        mid: test ? null : (mid ?? null),
        recipient: test ? null : recipient,
        bounce,
        blocked,
      })
      .abortSignal(AbortSignal.timeout(7000));
    return response(error ? 503 : 204);
  } catch {
    return response(503);
  }
}
