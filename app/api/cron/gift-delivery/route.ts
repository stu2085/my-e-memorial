import { createClient } from "@supabase/supabase-js";
import { deliverGift } from "../../../../lib/gift-delivery";

export const maxDuration = 60;
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return new Response(null, { status: 401 });
  if (process.env.VERCEL_ENV !== "production")
    return new Response(null, { status: 403 });
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
  const now = new Date().toISOString();
  const { data, error } = await db
    .from("memorial_gifts")
    .select("id")
    .eq("status", "purchased")
    .lte("delivery_retry_at", now)
    .gt("expires_at", now)
    .order("delivery_retry_at")
    .limit(10);
  if (error)
    return Response.json({ error: "Cannot read gift queue" }, { status: 500 });
  const results = await Promise.allSettled(
    data.map((g) => deliverGift(db, g.id)),
  );
  const failed = results.filter((r) => r.status === "rejected").length;
  return Response.json(
    { checked: data.length, failed },
    { status: failed ? 500 : 200 },
  );
}
