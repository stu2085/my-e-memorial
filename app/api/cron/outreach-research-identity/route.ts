import { createClient } from "@supabase/supabase-js";
import {
  BATCH_LIMIT, IDENTITY_SOURCE, IdentitySourceError, identityResult,
  lookupIdentityHints, prioritizeDomains, type DomainRow,
} from "../../../../lib/outreach/competitor-identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const columns = "domain,status,checked_at,everloved_backlinks,forevermissed_backlinks";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== "Bearer " + secret)
    return new Response(null,{status:401});
  if (process.env.VERCEL_ENV !== "production")
    return new Response(null,{status:403});
  // A separate, disabled-by-default pilot. Do not enable the legacy email
  // discovery setting, change auto-approval, or touch the sending schedule.
  if (process.env.MYEM_OUTREACH_IDENTITY_ENABLED !== "true")
    return Response.json({status:"disabled"});
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY)
    return new Response(null,{status:503});
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
  const started = new Date();
  const stamp = started.toISOString();
  const dbDeadline = AbortSignal.timeout(52000);

  const [settings, counts, source] = await Promise.all([
    db.from("outreach_settings").select("research_target_reserve").eq("id",1).abortSignal(dbDeadline).single(),
    db.rpc("outreach_dashboard_counts").abortSignal(dbDeadline),
    db.from("outreach_research_sources")
      .select("source_key,enabled,exhausted,last_run_at,last_error,updated_at,next_offset")
      .eq("source_key",IDENTITY_SOURCE).abortSignal(dbDeadline).maybeSingle(),
  ]);
  if (settings.error || counts.error || source.error)
    return new Response(null,{status:503});
  if (!source.data?.enabled || source.data.exhausted)
    return Response.json({status:"source_disabled"});
  const reserve = counts.data?.approved_remaining;
  const target = settings.data?.research_target_reserve;
  if (typeof reserve !== "number" || !Number.isInteger(reserve) || reserve < 0 ||
      typeof target !== "number" || !Number.isInteger(target) || target <= 0 ||
      !Number.isInteger(source.data.next_offset) || source.data.next_offset < 0)
    return new Response(null,{status:503});
  if (reserve >= target) return Response.json({status:"reserve_full",reserve,target});

  const last = Date.parse(source.data.last_run_at || "");
  if (Number.isFinite(last) && started.getTime()-last < 50*60000)
    return Response.json({status:"already_claimed"});
  const retry = source.data.last_error?.match(/^rate_limited until (.+)$/);
  if (retry && Date.parse(retry[1]) > started.getTime())
    return Response.json({status:"source_backoff"});

  // Compare-and-set claim: only one invocation may claim this source snapshot.
  // Expiration resumes work after a terminated invocation. Domain commits are
  // authoritative; the source offset is an informational counter only.
  const claim = await db.from("outreach_research_sources")
    .update({last_run_at:stamp,updated_at:stamp,last_error:null})
    .eq("source_key",IDENTITY_SOURCE).eq("enabled",true)
    .eq("exhausted",false).eq("updated_at",source.data.updated_at)
    .select("source_key").abortSignal(dbDeadline);
  if (claim.error) return new Response(null,{status:503});
  if (claim.data.length !== 1) return Response.json({status:"already_claimed"});

  let committed = 0, matches = 0, deferred = 0, skipped = 0;
  let failure: string | null = null;
  try {
    // Prioritize BOTH competitors first; the current cohort is small. Read a
    // bounded candidate set; the exact backlink total is only a ranking hint.
    const both = await db.from("outreach_competitor_domains").select(columns)
      .eq("status","pending").gt("everloved_backlinks",0).gt("forevermissed_backlinks",0)
      .order("everloved_backlinks",{ascending:false}).order("forevermissed_backlinks",{ascending:false})
      .order("domain").limit(150).abortSignal(dbDeadline);
    if (both.error) throw Error("queue_read_failed");
    let pool: DomainRow[] = both.data;
    if (pool.length < BATCH_LIMIT) {
      const single = await db.from("outreach_competitor_domains").select(columns)
        .eq("status","pending").or("everloved_backlinks.eq.0,forevermissed_backlinks.eq.0")
        .order("everloved_backlinks",{ascending:false}).order("forevermissed_backlinks",{ascending:false})
        .order("domain").limit(150).abortSignal(dbDeadline);
      if (single.error) throw Error("queue_read_failed");
      pool = pool.concat(single.data);
    }
    // Retry old deferrals after pending domains. Do not revisit permission
    // holds or other researchers' reviewed/qualified/duplicate records.
    if (!pool.length) {
      const old = await db.from("outreach_competitor_domains").select(columns)
        .eq("status","deferred")
        .lt("checked_at",new Date(started.getTime()-7*86400000).toISOString())
        .like("research_note","No exact US identity match found in Wikidata.%")
        .order("checked_at").order("domain").limit(150).abortSignal(dbDeadline);
      if (old.error) throw Error("queue_read_failed");
      pool = old.data;
    }
    const batch = prioritizeDomains(pool);
    if (batch.length) {
      const hints = await lookupIdentityHints(batch.map(row=>row.domain));
      for (const row of batch) {
        if (Date.now()-started.getTime() > 45000 || dbDeadline.aborted) break;
        const hint = hints.get(row.domain);
        if (!hint) { skipped++; continue; }
        let update = db.from("outreach_competitor_domains")
          .update(identityResult(hint,new Date().toISOString()))
          .eq("domain",row.domain).eq("status",row.status);
        update = row.checked_at === null ? update.is("checked_at",null) : update.eq("checked_at",row.checked_at);
        const result = await update.select("domain").abortSignal(dbDeadline);
        if (result.error) { skipped++; failure="domain_write_failed"; continue; }
        if (result.data.length !== 1) { skipped++; continue; }
        committed++;
        if (hint.kind === "match") matches++; else deferred++;
      }
    }
  } catch (err) {
    failure = err instanceof IdentitySourceError ?
      (err.retryAt ? `${err.reason} until ${err.retryAt}` : err.reason) :
      "identity_run_failed";
  }
  const finished = await db.from("outreach_research_sources")
    .update({next_offset:source.data.next_offset+committed,last_error:failure,updated_at:new Date().toISOString()})
    .eq("source_key",IDENTITY_SOURCE).eq("updated_at",stamp)
    .select("source_key").abortSignal(dbDeadline);
  if (finished.error || finished.data.length !== 1)
    return Response.json({status:"log_write_failed",committed,matches,deferred,skipped},{status:503});
  // Commit counts describe research leads only, never approved recipients.
  const ending = await db.rpc("outreach_dashboard_counts").abortSignal(dbDeadline);
  return Response.json({
    status:failure?"partial_or_failed":"complete",reserveBefore:reserve,
    reserveAfter:ending.error?null:ending.data?.approved_remaining??null,
    committed,matches,deferred,skipped,failure,
    qualifier:"untouched",emailsSent:0,
  },{status:failure||ending.error?503:200});
}
