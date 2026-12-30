import { createClient } from "@supabase/supabase-js";
import {
  CONTACT_SOURCE, discoverPermittedContact, permittedPage,
  type Candidate, type Permission,
} from "../../../../lib/outreach/permitted-contact";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const permissionColumns="id,candidate_id,website_url,page_url,permission_basis,evidence_url,review_notes,reviewed_at,expires_at,revoked_at,updated_at";
const candidateColumns="id,website_url,country,status,updated_at,qualification_result";
const object=(value:unknown):Record<string,unknown> =>
  value && typeof value==="object" && !Array.isArray(value)?value as Record<string,unknown>:{};

export async function GET(req:Request) {
  const secret=process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization")!=="Bearer "+secret) return new Response(null,{status:401});
  if (process.env.VERCEL_ENV!=="production") return new Response(null,{status:403});
  if (process.env.MYEM_OUTREACH_CONTACT_ENABLED!=="true") return Response.json({status:"disabled"});
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return new Response(null,{status:503});
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
  const started=Date.now(),stamp=new Date(started).toISOString(),deadline=AbortSignal.timeout(53000);
  const [settings,counts,source]=await Promise.all([
    db.from("outreach_settings").select("research_target_reserve").eq("id",1).abortSignal(deadline).single(),
    db.rpc("outreach_dashboard_counts").abortSignal(deadline),
    db.from("outreach_research_sources").select("enabled,exhausted,last_run_at,updated_at,next_offset")
      .eq("source_key",CONTACT_SOURCE).abortSignal(deadline).maybeSingle(),
  ]);
  if (settings.error||counts.error||source.error) return new Response(null,{status:503});
  if (!source.data?.enabled||source.data.exhausted) return Response.json({status:"source_disabled"});
  const reserve=counts.data?.approved_remaining,target=settings.data?.research_target_reserve;
  if (!Number.isInteger(reserve)||reserve<0||!Number.isInteger(target)||target<=0||
      !Number.isInteger(source.data.next_offset)||source.data.next_offset<0) return new Response(null,{status:503});
  if (reserve>=target) return Response.json({status:"reserve_full",reserve,target});
  if (started-Date.parse(source.data.last_run_at||"")<50*60000) return Response.json({status:"already_claimed"});
  const claim=await db.from("outreach_research_sources").update({last_run_at:stamp,updated_at:stamp,last_error:null})
    .eq("source_key",CONTACT_SOURCE).eq("enabled",true).eq("exhausted",false).eq("updated_at",source.data.updated_at)
    .select("source_key").abortSignal(deadline);
  if (claim.error||claim.data.length!==1) return Response.json({status:claim.error?"claim_failed":"already_claimed"},{status:claim.error?503:200});

  let cursor=source.data.next_offset,scanned=0,checked=0,committed=0,leads=0;
  let failure:string|null=null;
  const seenDomains=new Set<string>();
  try {
    // Permission records are page-specific and candidate-specific. A stable
    // rotating cursor stops permanently blocked or completed rows from
    // starving later permissions. At most 3 network checks per invocation.
    const page=await db.from("outreach_website_permissions").select(permissionColumns)
      .is("revoked_at",null).gt("expires_at",stamp).lte("reviewed_at",stamp)
      .order("id").range(cursor,cursor+19).abortSignal(deadline);
    if (page.error) throw Error("permission_read_failed");
    const rows=page.data as Permission[];
    if (!rows.length) cursor=0;
    for (const p of rows) {
      if (checked>=3||Date.now()-started>38000||deadline.aborted) break;
      cursor++;scanned++;
      const candidate=await db.from("outreach_research_candidates").select(candidateColumns).eq("id",p.candidate_id)
        .abortSignal(deadline).maybeSingle();
      if (candidate.error) throw Error("candidate_read_failed");
      if (!candidate.data) continue;
      const c=candidate.data as Candidate;
      const url=permittedPage(p,c);
      if (!url) continue;
      const previous=object(object(c.qualification_result).permitted_contact_leads);
      const old=object(previous[p.id]);
      if (old.permission_updated_at===p.updated_at && Date.now()-Date.parse(String(old.checked_at))<7*86400000) continue;
      const domain=url.hostname.replace(/^www\./,"");
      if (seenDomains.has(domain)) continue;
      // Re-read the exact permission before requesting the page.
      const verify=await db.from("outreach_website_permissions").select(permissionColumns).eq("id",p.id)
        .eq("updated_at",p.updated_at).is("revoked_at",null).gt("expires_at",new Date().toISOString())
        .abortSignal(deadline).maybeSingle();
      if (verify.error) throw Error("permission_recheck_failed");
      if (!verify.data || !permittedPage(verify.data as Permission,c)) continue;
      seenDomains.add(domain);checked++;
      const result=await discoverPermittedContact(verify.data as Permission,c);
      if (result.outcome==="permission_required") continue;
      const still=await db.from("outreach_website_permissions").select("id").eq("id",p.id)
        .eq("updated_at",p.updated_at).is("revoked_at",null).gt("expires_at",new Date().toISOString())
        .abortSignal(deadline).maybeSingle();
      if (still.error) throw Error("permission_recheck_failed");
      if (!still.data) continue;
      const now=new Date().toISOString();
      // Keep previous qualification fields and status unchanged. This is an
      // unverified observation, not an approval, letter or evidence submission.
      // Compare-and-set prevents overwriting a concurrent qualification result.
      const entries=Object.entries(previous).filter(([id])=>id!==p.id).slice(-7);
      const saved=await db.from("outreach_research_candidates").update({
        qualification_result:{...object(c.qualification_result),permitted_contact_leads:{
          ...Object.fromEntries(entries),
          [p.id]:{permission_id:p.id,permission_updated_at:p.updated_at,website_url:p.website_url,
            page_url:p.page_url,checked_at:now,...result,qualification:"not_verified"},
        }},
        updated_at:now,
      }).eq("id",c.id).eq("status",c.status).eq("updated_at",c.updated_at).select("id").abortSignal(deadline);
      if (saved.error) {failure="lead_write_failed";continue;}
      if (saved.data.length===1) {committed++;if(result.outcome==="lead") leads++;}
    }
    if (rows.length<20 && scanned===rows.length) cursor=0;
  } catch(err) {
    const known=["permission_read_failed","candidate_read_failed","permission_recheck_failed"];
    failure=err instanceof Error&&known.includes(err.message)?err.message:"contact_run_failed";
  }
  const finish=await db.from("outreach_research_sources").update({next_offset:cursor,last_error:failure,updated_at:new Date().toISOString()})
    .eq("source_key",CONTACT_SOURCE).eq("updated_at",stamp).select("source_key").abortSignal(deadline);
  if (finish.error||finish.data.length!==1) return Response.json({status:"log_write_failed",checked,committed,leads},{status:503});
  return Response.json({status:failure?"partial_or_failed":scanned?"complete":"no_permitted_pages",
    reserve,scanned,checked,committed,leads,approved:0,emailsSent:0,failure},{status:failure?503:200});
}
