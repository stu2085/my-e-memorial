import { createClient } from "@supabase/supabase-js";
import { runResearchPilot } from "../../../../lib/outreach/research-pilot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: Request) {
  const env = process.env;
  if (!env.CRON_SECRET || req.headers.get("authorization") !== "Bearer " + env.CRON_SECRET) return new Response(null, { status: 401 });
  if (env.VERCEL_ENV !== "production") return new Response(null, { status: 403 });
  if (env.OUTREACH_RESEARCH_PILOT_ENABLED !== "true") return Response.json({ status: "disabled" });
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ status: "config_missing" }, { status: 503 });
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const result = await runResearchPilot({
    readDatabase: async () => {
      const counts = await db.rpc("outreach_dashboard_counts").abortSignal(AbortSignal.timeout(5000));
      if (counts.error) throw new Error("database counts unavailable");
      const settings = await db.from("outreach_settings").select("research_target_reserve,auto_approve").eq("id", 1).abortSignal(AbortSignal.timeout(5000)).single();
      if (settings.error) throw new Error("database settings unavailable");
      return { reserve: counts.data?.approved_remaining, target: settings.data?.research_target_reserve, autoApprove: settings.data?.auto_approve };
    },
    readQueue: async () => {
      const dueBefore = new Date(Date.now() - 7 * 86400000).toISOString();
      const queue = await db.from("outreach_competitor_domains")
        .select("domain,status,everloved_backlinks,forevermissed_backlinks", { count: "exact" })
        .or("status.eq.pending,and(status.eq.deferred,checked_at.lt." + dueBefore + ")")
        .order("domain")
        .limit(1000)
        .abortSignal(AbortSignal.timeout(5000));
      if (queue.error || queue.count === null || !queue.data) throw new Error("database queue unavailable");
      return { rows: queue.data, count: queue.count };
    },
    log: (event) => console.info("Outreach research pilot", JSON.stringify(event)),
  });
  return Response.json(result, { status: result.status === "ok" ? 200 : 503 });
}
