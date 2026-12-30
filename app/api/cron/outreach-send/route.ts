import { createClient } from "@supabase/supabase-js";
import { smtpConfigured, submitOutreach } from "../../../../lib/outreach/smtp";
import { recordWorkerHealth } from "../../../../lib/outreach/worker-health";
import { dispatchOne } from "../../../../lib/outreach/dispatch";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(req: Request) {
  const env = process.env;
  if (
    !env.CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + env.CRON_SECRET
  )
    return new Response(null, { status: 401 });
  if (env.VERCEL_ENV !== "production")
    return new Response(null, { status: 403 });
  if (env.OUTREACH_SMTP_ENABLED !== "true")
    return Response.json({ status: "disabled" });
  if (
    !smtpConfigured(env) ||
    !env.NEXT_PUBLIC_SUPABASE_URL ||
    !env.SUPABASE_SERVICE_ROLE_KEY
  )
    return new Response(null, { status: 503 });
  const db = createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const started = new Date().toISOString();
  const claim = async (reservation: string | null) => {
    const { data, error } = await db.rpc("outreach_dispatch", { reservation });
    if (error) throw Error();
    return data;
  };
  try {
    const status = await dispatchOne(
      {
        reserve: () => claim(null),
        confirm: claim,
        finish: async (mid, outcome) => {
          const { data, error } = await db.rpc("outreach_finish_dispatch", {
            mid,
            outcome,
          });
          if (error || (!data && outcome !== "cancelled")) throw Error();
        },
      },
      (mail) => submitOutreach(mail, env),
    );
    await recordWorkerHealth(db, "sender", status, started);
    return Response.json(
      { status },
      { status: ["failed", "uncertain"].includes(status) ? 503 : 200 },
    );
  } catch {
    await db
      .from("outreach_settings")
      .update({ enabled: false, updated_at: new Date().toISOString() })
      .eq("id", 1);
    await recordWorkerHealth(db, "sender", "review_required", started);
    return Response.json({ status: "review required" }, { status: 503 });
  }
}

