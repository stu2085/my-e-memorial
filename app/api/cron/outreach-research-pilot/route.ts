import { createClient } from "@supabase/supabase-js";
import { runResearchPilot } from "../../../../lib/outreach/research-pilot";
import { INDEX_TABLE,LEGACY_REVIEW_CUTOFF,eligibleTarget,domainFromWebsite,runIndexedPilot,searchIndexedContact } from "../../../../lib/outreach/indexed-search";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const TABLE = "outreach_verified_intake";
const STATUS_FIELDS = "id,domain,status,outcome,candidate_id,queued_at,completed_at";
const MAX_BYTES = 24_000;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const response = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const only = (v: Record<string, unknown>, allowed: string[]) => Object.keys(v).every(k => allowed.includes(k));
const nonempty = (v: unknown) => typeof v === "string" && v.trim().length > 0;
const hostname = (v: unknown) => {
  try {
    if (typeof v !== "string") return "";
    const parsed = new URL(v);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) return "";
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch { return ""; }
};

function access(req: Request): Response | null {
  const env = process.env;
  if (!env.CRON_SECRET || req.headers.get("authorization") !== "Bearer " + env.CRON_SECRET) return new Response(null, { status: 401 });
  if (env.VERCEL_ENV !== "production") return new Response(null, { status: 403 });
  if (env.OUTREACH_RESEARCH_PILOT_ENABLED !== "true") return response({ status: "disabled" }, req.method === "POST" ? 503 : 200);
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return response({ status: "config_missing" }, 503);
  return null;
}
function database() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
}
async function boundedJson(req: Request): Promise<unknown> {
  if (!req.body || Number(req.headers.get("content-length") || 0) > MAX_BYTES) throw new Error("body");
  const reader = req.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0, body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) { await reader.cancel(); throw new Error("body"); }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally { reader.releaseLock(); }
}
function validIntake(input: unknown): input is Record<string, unknown> {
  if (!record(input) || !only(input, ["id","domain","expected_status","expected_checked_at","prospect","evidence"])) return false;
  const { id, domain, expected_status, expected_checked_at, prospect, evidence } = input;
  if (typeof id !== "string" || !UUID.test(id) || typeof domain !== "string" || domain.length > 253 || !DOMAIN.test(domain) || /\.(invalid|test|example|localhost)$/.test(domain)) return false;
  if (typeof expected_status !== "string" || !["pending","needs_review","deferred"].includes(expected_status) || !(expected_checked_at === null || (typeof expected_checked_at === "string" && expected_checked_at.length <= 40 && Number.isFinite(Date.parse(expected_checked_at))))) return false;
  if (!record(prospect) || !record(evidence) || !only(prospect, ["name","category","state","city","website","source","evidence","fit","basis","checked"]) || !only(evidence, ["verified","terms_checked","website","email","contact_url","identity_url","relevance_url","basis","fit","professional_name","professional_title","resource_title"])) return false;
  if (prospect.checked !== true || evidence.verified !== true || evidence.terms_checked !== true || !["name","category","state","city","website","source","evidence","fit","basis"].every(k=>nonempty(prospect[k])) || !["website","email","contact_url","identity_url","relevance_url","basis","fit"].every(k=>nonempty(evidence[k]))) return false;
  // The DB requires a matching current competitor record and verified intake for
  // official-site identity evidence; separate official contact/relevance pages are allowed.
  if (hostname(prospect.website) !== domain || evidence.website !== prospect.website || evidence.identity_url !== prospect.source || evidence.relevance_url !== prospect.evidence || !hostname(evidence.identity_url) || hostname(evidence.relevance_url) !== domain || hostname(evidence.contact_url) !== domain) return false;
  return Buffer.byteLength(JSON.stringify(prospect)) <= 6000 && Buffer.byteLength(JSON.stringify(evidence)) <= 12000;
}

// Trusted research intake only: no website fetching, inference, approval or sending here.
// The private database owner consumes the queue and runs the existing safeguards.
export async function POST(req: Request) {
  const denied = access(req);
  if (denied) return denied;
  let payload: unknown;
  try { payload = await boundedJson(req); } catch { return response({ status: "invalid_body" }, 400); }
  if (!validIntake(payload)) return response({ status: "invalid_evidence" }, 400);
  const db = database();
  try {
    const inserted = await db.from(TABLE).insert(payload).abortSignal(AbortSignal.timeout(5000));
    if (inserted.error) return response({ status: inserted.error.code === "23505" ? "already_queued_or_duplicate" : "intake_unconfirmed", id: payload.id }, inserted.error.code === "23505" ? 409 : 503);
    const confirmed = await db.from(TABLE).select(STATUS_FIELDS).eq("id", String(payload.id)).abortSignal(AbortSignal.timeout(5000)).single();
    if (confirmed.error || !confirmed.data || confirmed.data.id !== payload.id || confirmed.data.domain !== payload.domain) return response({ status: "intake_unconfirmed", id: payload.id }, 503);
    console.info("Outreach verified intake", JSON.stringify({ id: confirmed.data.id, domain: confirmed.data.domain, status: confirmed.data.status }));
    return response({ status: "intake_saved", intake: confirmed.data }, 202);
  } catch { return response({ status: "intake_unconfirmed", id: payload.id }, 503); }
}

// The separate pilot records unverified leads only. No change to the qualified intake or sender.
async function indexedDiscovery(db:ReturnType<typeof database>,key:string) {
  const deadline=()=>AbortSignal.timeout(3000);
  const dueBefore=new Date(Date.now()-7*86400000).toISOString();
  const [targets,prior,candidates,organizations]=await Promise.all([
    db.from("outreach_competitor_domains").select("domain,status,checked_at,research_note,everloved_backlinks,forevermissed_backlinks",{count:"exact"})
      .or("status.eq.pending,and(status.eq.needs_review,checked_at.lt."+LEGACY_REVIEW_CUTOFF+"),and(status.eq.deferred,checked_at.lt."+dueBefore+")").limit(1000).abortSignal(deadline()),
    db.from(INDEX_TABLE).select("domain,outcome,hour_slot",{count:"exact"}).limit(1000).abortSignal(deadline()),
    db.from("outreach_research_candidates").select("website_url",{count:"exact"}).limit(1000).abortSignal(deadline()),
    db.from("outreach_organizations").select("website_domain",{count:"exact"}).limit(1000).abortSignal(deadline())
  ]);
  if([targets,prior,candidates,organizations].some(r=>r.error||!r.data||r.count===null||r.count!==r.data.length))return {status:"research_snapshot_unconfirmed",attempted:0,leads:0,approvals:0,emailsSent:0};
  return runIndexedPilot({
    targets:targets.data!,attempts:prior.data!,
    existingDomains:[...candidates.data!.map(x=>domainFromWebsite(x.website_url)),...organizations.data!.map(x=>String(x.website_domain||"").toLowerCase().replace(/^www\./,""))],
    claim:async row=>{
      const saved=await db.from(INDEX_TABLE).insert(row).abortSignal(deadline());
      if(saved.error)return false;
      const read=await db.from(INDEX_TABLE).select("id,domain,outcome").eq("id",row.id).abortSignal(deadline()).single();
      return !read.error&&read.data?.id===row.id&&read.data?.domain===row.domain&&read.data?.outcome==="started";
    },
    complete:async(id,finding)=>{
      const saved=await db.from(INDEX_TABLE).update({...finding,completed_at:new Date().toISOString()}).eq("id",id).eq("outcome","started").abortSignal(deadline());
      if(saved.error)return false;
      const read=await db.from(INDEX_TABLE).select("id,outcome").eq("id",id).abortSignal(deadline()).single();
      return !read.error&&read.data?.id===id&&read.data?.outcome===finding.outcome;
    },
    search:domain=>searchIndexedContact(domain,key)
  });
}

export async function GET(req: Request) {
  const denied = access(req);
  if (denied) return denied;
  const db = database();
  const id = new URL(req.url).searchParams.get("intake_id");
  if (id !== null) {
    if (!UUID.test(id)) return response({ status: "invalid_id" }, 400);
    try {
      const item = await db.from(TABLE).select(STATUS_FIELDS).eq("id", id).abortSignal(AbortSignal.timeout(5000)).maybeSingle();
      if (item.error) return response({ status: "intake_status_unavailable" }, 503);
      return item.data ? response({ status: "ok", intake: item.data }) : response({ status: "not_found" }, 404);
    } catch { return response({ status: "intake_status_unavailable" }, 503); }
  }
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
        .select("domain,status,checked_at,research_note,everloved_backlinks,forevermissed_backlinks", { count: "exact" })
        .or("status.eq.pending,and(status.eq.needs_review,checked_at.lt." + LEGACY_REVIEW_CUTOFF + "),and(status.eq.deferred,checked_at.lt." + dueBefore + ")")
        .order("domain")
        .limit(1000)
        .abortSignal(AbortSignal.timeout(5000));
      if (queue.error || queue.count === null || !queue.data || queue.data.length !== queue.count) throw new Error("database queue unavailable");
      const eligible = queue.data.filter(eligibleTarget);
      return { rows: eligible, count: eligible.length };
    },
    log: (event) => console.info("Outreach research pilot", JSON.stringify(event)),
  });

  // This scheduled diagnostic observes only the handoff outcomes; it cannot invent evidence.
  let intake: unknown = { status: "unavailable" };
  try {
    const latest = await db.from(TABLE).select(STATUS_FIELDS).order("queued_at", { ascending: false }).limit(10).abortSignal(AbortSignal.timeout(5000));
    if (!latest.error && latest.data) intake = { status: "ok", latest: latest.data };
  } catch { /* Keep the independent queue diagnostic result. */ }
  console.info("Outreach verified intake observation", JSON.stringify({ runId: result.runId, intake }));
  let indexed:unknown={status:"disabled"};
  if(process.env.OUTREACH_INDEXED_SEARCH_ENABLED==="true") {
    if(result.status!=="ok")indexed={status:"database_snapshot_unconfirmed"};
    else if(process.env.OUTREACH_INDEXED_SEARCH_PERMISSION_CONFIRMED!=="true")indexed={status:"provider_permission_unconfirmed"};
    else if(!process.env.EXA_API_KEY?.trim())indexed={status:"missing_free_plan_key"};
    else {
      try{indexed=await indexedDiscovery(db,process.env.EXA_API_KEY.trim());}
      catch{indexed={status:"research_unconfirmed"};}
    }
  }
  console.info("Outreach indexed research",JSON.stringify({runId:result.runId,indexed}));
  return response({ ...result, intake, indexed }, result.status === "ok" ? 200 : 503);
}
