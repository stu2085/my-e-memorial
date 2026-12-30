import { createClient } from "@supabase/supabase-js";
import { recordWorkerHealth } from "../../../../lib/outreach/worker-health";
import { checkPage, resultFor } from "../../../../lib/outreach/backlinks";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== "Bearer " + secret)
    return new Response(null, { status: 401 });
  if (process.env.VERCEL_ENV !== "production")
    return new Response(null, { status: 403 });
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
  const started = new Date().toISOString();
  const failure = async () => {
    await recordWorkerHealth(db, "backlinks", "check_failed", started);
    return new Response(null, { status: 503 });
  };
  const { data, error } = await db
    .from("outreach_backlinks")
    .select(
      "id,source_url,destination_url,status,first_verified_at,missing_once,check_version,outreach_organizations!inner(website_url)",
    )
    .not("check_permission", "is", null)
    .gt("permission_until", new Date(Date.now() + 60000).toISOString())
    .or(
      "last_checked_at.is.null,last_checked_at.lt." +
        new Date(Date.now() - 86400000).toISOString(),
    )
    .order("last_checked_at", { ascending: true, nullsFirst: true })
    .order("id")
    .limit(4);
  if (error) return failure();
  let checked = 0;
  for (const row of data) {
    const org = Array.isArray(row.outreach_organizations)
      ? row.outreach_organizations[0]
      : row.outreach_organizations;
    const outcome = await checkPage(
      row.source_url,
      org?.website_url,
      row.destination_url,
    );
    const result = await db
      .from("outreach_backlinks")
      .update({
        ...resultFor(row, outcome),
        last_checked_at: new Date().toISOString(),
      })
      .eq("id", row.id)
      .eq("check_version", row.check_version)
      .select("id");
    if (result.error) return failure();
    checked += result.data.length;
  }
  await recordWorkerHealth(db, "backlinks", data.length ? "checked" : "no_due", started);
  return Response.json({ checked });
}
