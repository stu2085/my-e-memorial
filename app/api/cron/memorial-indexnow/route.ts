import { createClient } from "@supabase/supabase-js";
import { submitRemovedMemorials, validIndexNowKey } from "../../../../lib/memorial-indexnow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(req: Request) {
  const env = process.env;
  if (!env.CRON_SECRET || req.headers.get("authorization") !== "Bearer " + env.CRON_SECRET)
    return new Response(null, {status:401});
  if (env.VERCEL_ENV !== "production") return new Response(null, {status:403});
  const key = env.INDEXNOW_KEY;
  if (!validIndexNowKey(key)) return Response.json({status:"not configured"}, {status:503});
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return new Response(null, {status:503});
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{
    auth:{persistSession:false,autoRefreshToken:false},
  });
  try {
    const {data,error} = await db.from("pending_memorial_indexnow_removals")
      .select("id,slug,removed_at").order("last_attempted_at",{ascending:true,nullsFirst:true})
      .order("removed_at",{ascending:true}).limit(25);
    if (error) throw Error("Queue unavailable");
    const outcome = await submitRemovedMemorials(key,data ?? [],async attempts=>{
      const {error} = await db.from("memorial_indexnow_submissions")
        .upsert(attempts,{onConflict:"memorial_id,removed_at"});
      if (error) throw Error("Could not record submission results");
    });
    return Response.json(outcome,{status:outcome.retry ? 503 : 200});
  } catch {
    // Do not log the key, removed memorial slugs or provider response bodies.
    return Response.json({status:"retry required"},{status:503});
  }
}
