import { createClient } from "@supabase/supabase-js";
import { checkBingSource } from "../../../../lib/outreach/bing-contact-policy";
import { readBingPublicPage } from "../../../../lib/outreach/backlinks";
import { runResearchPilot, readCompleteSnapshot } from "../../../../lib/outreach/research-pilot";
import { LEGACY_REVIEW_CUTOFF,eligibleTarget } from "../../../../lib/outreach/indexed-search";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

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


async function runBingContactDiscovery(db:ReturnType<typeof database>,reserve:number,target:number) {
  const summary={attempted:0,queued:0,held:0,errors:0};
  if(reserve>=target)return {...summary,status:"reserve_full"};
  const [sources,attempts]=await Promise.all([
    readCompleteSnapshot((from,to)=>db.from("outreach_competitor_domains").select("domain,website_url,status,checked_at,research_note,everloved_backlinks,forevermissed_backlinks",{count:"exact"}).eq("status","pending").order("domain").range(from,to).abortSignal(AbortSignal.timeout(5000))),
    readCompleteSnapshot((from,to)=>db.from("outreach_bing_contact_attempts").select("domain",{count:"exact"}).order("domain").range(from,to).abortSignal(AbortSignal.timeout(5000)))
  ]);
  const seen=new Set(attempts.map(x=>x.domain));
  const next=sources.filter(x=>!seen.has(x.domain)&&eligibleTarget(x))
    .sort((a,b)=>Number(b.everloved_backlinks>0&&b.forevermissed_backlinks>0)-Number(a.everloved_backlinks>0&&a.forevermissed_backlinks>0)
      || Number(/funeral|cremat|hospice|grief|memorial|genealog|senior/i.test(b.domain))-Number(/funeral|cremat|hospice|grief|memorial|genealog|senior/i.test(a.domain))
      || b.everloved_backlinks+b.forevermissed_backlinks-a.everloved_backlinks-a.forevermissed_backlinks);
  // A finite invocation can process multiple independent sources. Durable
  // claims mean the next cron invocation resumes with the next unattempted domain.
  await Promise.all(next.slice(0,Math.min(4,target-reserve)).map(async s=>{
    const claim=await db.from("outreach_bing_contact_attempts").insert({domain:s.domain});
    if(claim.error){if(claim.error.code!=="23505")summary.errors++;return;}
    summary.attempted++;
    let outcome="error",facebookUrl:string|undefined,intakeId:string|undefined,failureDetail:string|undefined;
    try{
      const root=new URL("/",s.website_url).href;
      const result=await checkBingSource(root,url=>readBingPublicPage(url,root,reason=>{failureDetail=reason;}),{ever:s.everloved_backlinks,forever:s.forevermissed_backlinks});
      outcome=result.outcome;facebookUrl=result.facebookUrl;
      if(result.geography==="outside_us")failureDetail="confirmed_outside_us";
      else if(result.relevance==="unrelated")failureDetail="confirmed_unrelated";
      else if(result.relevance==="relevant"&&result.identityConfirmed&&result.geography==="us")
        failureDetail=["relevance_confirmed_us",failureDetail].filter(Boolean).join(":").slice(0,120);
      else if(result.relevance==="relevant")failureDetail=["relevance_confirmed_identity_unverified",failureDetail].filter(Boolean).join(":").slice(0,120);
      else failureDetail=["relevance_unverified",failureDetail].filter(Boolean).join(":").slice(0,120);
      if(outcome==="verified"&&result.prospect&&result.evidence){
        const conflict=await db.rpc("outreach_check_recipient_conflicts",{p_domain:s.domain,p_email:result.evidence.email});
        // RPC signature may vary; do not proceed on a failed/ambiguous check.
        if(conflict.error||conflict.data?.blocked!==false)outcome=conflict.error?"intake_unconfirmed":"duplicate_or_blocked";
        else{
          const id=crypto.randomUUID();
          const payload={id,domain:s.domain,expected_status:s.status,expected_checked_at:s.checked_at,prospect:result.prospect,evidence:result.evidence};
          if(!validIntake(payload))outcome="intake_unconfirmed";
          else{
            const queued=await db.from(TABLE).insert(payload).select("id").single();
            if(queued.error||queued.data?.id!==id)outcome="intake_unconfirmed";
            else {intakeId=id;summary.queued++;}
          }
        }
      }
    }catch{outcome="error";}
    const saved=await db.from("outreach_bing_contact_attempts").update({outcome,completed_at:new Date().toISOString(),facebook_url:facebookUrl??null,intake_id:intakeId??null,failure_detail:failureDetail??null}).eq("domain",s.domain).eq("outcome","started");
    if(saved.error||outcome==="error"||outcome==="intake_unconfirmed")summary.errors++;
    else if(outcome!=="verified"){
      summary.held++;
      if(outcome==="invalid_source"&&["confirmed_outside_us","confirmed_unrelated"].includes(failureDetail||"")){
        let exclusion=db.from("outreach_competitor_domains")
          .update({status:"ineligible",checked_at:new Date().toISOString(),research_note:[s.research_note,failureDetail==="confirmed_outside_us"?"Official organization metadata confirms a location outside the United States.":"Official organization metadata identifies an unrelated business category."].filter(Boolean).join("\n")})
          .eq("domain",s.domain).eq("status","pending");
        exclusion=s.checked_at===null?exclusion.is("checked_at",null):exclusion.eq("checked_at",s.checked_at);
        exclusion=s.research_note===null?exclusion.is("research_note",null):exclusion.eq("research_note",s.research_note);
        const excluded=await exclusion.select("domain").maybeSingle();
        if(excluded.error||excluded.data?.domain!==s.domain)summary.errors++;
      }
    }
  }));
  return {...summary,remainingUnattempted:Math.max(0,next.length-summary.attempted),status:summary.errors?"partial":next.length?"processed":"source_exhausted"};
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
      const queue = await readCompleteSnapshot((from,to)=>db.from("outreach_competitor_domains")
        .select("domain,status,checked_at,research_note,everloved_backlinks,forevermissed_backlinks", { count: "exact" })
        .or("status.eq.pending,and(status.eq.needs_review,checked_at.lt." + LEGACY_REVIEW_CUTOFF + "),and(status.eq.deferred,checked_at.lt." + dueBefore + ")")
        .order("domain")
        .range(from,to)
        .abortSignal(AbortSignal.timeout(5000)));
      const eligible = queue.filter(eligibleTarget);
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
  const indexed = {status:"disabled_bing_only"};
  let contactDiscovery:unknown={status:"database_snapshot_unconfirmed"};
  if(result.status==="ok"){
    try{contactDiscovery=await runBingContactDiscovery(db,result.reserve,result.target);}catch{contactDiscovery={status:"error"};}
  }
  console.info("Bing contact discovery",JSON.stringify({runId:result.runId,contactDiscovery}));
  console.info("Outreach indexed research",JSON.stringify({runId:result.runId,indexed}));
  return response({ ...result, intake, indexed, contactDiscovery }, result.status === "ok" ? 200 : 503);
}
