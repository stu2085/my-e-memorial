import { parseBingBacklinks, newBingSources, reportDomain } from "../../../../lib/outreach/bing-backlinks";
import { partnerWebsite } from "../../../../lib/partners";
import { smtpConfigured, submitOutreach } from "../../../../lib/outreach/smtp";
import { testRecipients, TEST_SUBJECT, TEST_BODY } from "../../../../lib/outreach/test-mail";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  categories,
  states,
  competitorDomainStatus,
  manualFacebookStatus,
  locationReviewStatus,
  manualResearchFromProvenance,
  withManualResearchProvenance,
  type CompetitorDomain,
  url as web,
  allocate,
  withDeliveryStatuses,
  type Row,
  type Message,
} from "../../../admin/outreach/model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ADMIN_EMAIL = "mike@realchoicerealestate.com";

function fail(error: string, status = 400) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return fail("Server configuration missing.", 503);
  }

  const db = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const authorization = req.headers.get("authorization") || "";

  if (!authorization.startsWith("Bearer ")) {
    return fail("Sign in required.", 401);
  }

  const { data: auth, error: authError } = await db.auth.getUser(
    authorization.slice(7),
  );

  if (
    authError ||
    auth.user?.email?.toLowerCase() !== ADMIN_EMAIL ||
    !auth.user?.email_confirmed_at
  ) {
    return fail("Access denied.", 403);
  }

  const ok = (data: unknown = { ok: true }) =>
    NextResponse.json(data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  const conflict = () =>
    fail("Record changed or unavailable. Refresh before trying again.", 409);
  const invalid = () =>
    fail("Check the required fields, email address and website links.");
  const uuid = (v: unknown) =>
    typeof v === "string" &&
    /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
  const email = (s: string) =>
    /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s) && s.length <= 254;
  const settings = () =>
    db
      .from("outreach_settings")
      .select(
        "enabled,auto_approve,bulko_test_at,bulko_matched_at,bulko_unmatched_at,reply_checked_at,reply_check_failed_at,daily_new_limit,followup_days,updated_at,business_mailing_address,sender_name,business_name,unsubscribe_footer,research_geography",
      )
      .eq("id", 1)
      .single();
  async function rows(table: string, fields: string, orderColumn = "id") {
    const result: unknown[] = [];
    for (let start = 0; ; start += 500) {
      const res = await db
        .from("outreach_" + table)
        .select(fields)
        .order(orderColumn)
        .range(start, start + 499);
      if (res.error) throw Error("Read failed");
      result.push(...res.data);
      if (res.data.length < 500) return result;
    }
  }
  try {
    const b = await req.json();
    const op = b.action;
    if (op === "programHealth") {
      const { data, error } = await db.rpc("outreach_program_health");
      if (error || !data) return fail("Program status unavailable. Health diagnostics may not be installed.", 503);
      return ok({
        ...data,
        production: process.env.VERCEL_ENV === "production",
        smtp_enabled: process.env.OUTREACH_SMTP_ENABLED === "true",
        smtp_configured: smtpConfigured(),
        webhook_configured: !!process.env.BULKO_WEBHOOK_SECRET?.trim().startsWith("whsec_"),
      });
    }
    if (op === "importBingBacklinks") {
      if (process.env.VERCEL_ENV !== "production") return fail("Import is available in production only.", 403);
      let report: ReturnType<typeof parseBingBacklinks>;
      try { report = parseBingBacklinks(b.csv); } catch (e) { return fail(e instanceof Error ? e.message : "Invalid Bing report."); }
      const [domains, orgs, candidates, messages, suppressions, backlinks] = await Promise.all([
        rows("competitor_domains", "domain", "domain"),
        rows("organizations", "website_domain,website_url,contact_email"),
        rows("research_candidates", "website_url"),
        rows("correspondence", "from_email,to_email"),
        rows("suppressions", "email_address"),
        rows("backlinks", "source_url"),
      ]) as Record<string, string | null>[][];
      const emailDomain = (v: string | null) => v?.split("@").pop() || "";
      const seen = [
        ...domains.map(o=>o.domain || ""),
        ...orgs.flatMap(o=>[o.website_domain || "",o.website_url || "",emailDomain(o.contact_email)]),
        ...candidates.map(o=>o.website_url || ""),
        ...messages.flatMap(o=>[emailDomain(o.from_email),emailDomain(o.to_email)]),
        ...suppressions.map(o=>emailDomain(o.email_address)),
        ...backlinks.map(o=>o.source_url || ""),
      ].map(reportDomain).filter(Boolean);
      const fresh = newBingSources(report.sources,seen);
      const stamp = new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
      let added = 0;
      if (fresh.length) {
        const saved = await db.from("outreach_competitor_domains").upsert(
          fresh.map(s=>({...s,source_label:"Bing Webmaster Tools - "+stamp+" - Similar Sites import",status:"pending"})),
          {onConflict:"domain",ignoreDuplicates:true}).select("domain");
        if (saved.error || !saved.data) return fail("Import not confirmed. Reload Backlink Sources before retrying.",503);
        added = saved.data.length;
      }
      return ok({total:report.total, sources:report.sources.length, added, skipped:report.total-added});
    }
    if (op === "markBacklinkIneligible") {
      // Administrator's manual disposition of a completed Facebook-review source.
      // Retain discovery evidence and history; do not modify any outreach letters.
      if (process.env.VERCEL_ENV !== "production") return fail("Available in production only.", 403);
      const domain = reportDomain(b.domain);
      const reason = typeof b.reason === "string" ? b.reason.trim() : "";
      if (!domain || domain !== b.domain || !reason || reason.length > 500 || /[\x00-\x1f\x7f]/.test(reason)) return fail("Enter a brief reason for marking this source ineligible.");
      const [source,attempt,existing] = await Promise.all([
        db.from("outreach_competitor_domains").select("domain,website_url,status,research_note,evidence_url,checked_at,everloved_backlinks,forevermissed_backlinks,source_label").eq("domain",domain).maybeSingle(),
        db.from("outreach_bing_contact_attempts").select("outcome,completed_at,facebook_url,failure_detail").eq("domain",domain).maybeSingle(),
        db.from("outreach_organizations").select("id").eq("website_domain",domain).limit(1),
      ]);
      if (source.error || attempt.error || existing.error) return fail("Unable to confirm the source.",503);
      if (!source.data || !attempt.data?.completed_at || existing.data?.length ||
          !source.data.source_label?.startsWith("Bing Webmaster Tools - ") ||
          ![manualFacebookStatus,locationReviewStatus].includes(competitorDomainStatus({...source.data,contact_discovery:attempt.data} as CompetitorDomain))) return conflict();
      if (b.expectedStatus !== source.data.status || b.expectedCheckedAt !== source.data.checked_at || b.expectedNote !== source.data.research_note) return conflict();
      const prior = source.data.research_note;
      const note = [prior, "Manual ineligible: " + reason].filter(Boolean).join("\n");
      let update = db.from("outreach_competitor_domains")
        .update({status:"ineligible",research_note:note,checked_at:new Date().toISOString()})
        .eq("domain",domain).eq("status",source.data.status);
      update = source.data.checked_at === null ? update.is("checked_at",null) : update.eq("checked_at",source.data.checked_at);
      update = prior === null ? update.is("research_note",null) : update.eq("research_note",prior);
      const saved = await update.select("domain,status,research_note,checked_at").maybeSingle();
      if (saved.error || saved.data?.status !== "ineligible") return conflict();
      return ok(saved.data);
    }
    if (op === "competitorDomains") {
      // Read-only, administrator-authenticated inventory; fetch in stable domain order.
      const [domains,attempts]=await Promise.all([
        rows("competitor_domains","domain,website_url,status,research_note,evidence_url,checked_at,everloved_backlinks,forevermissed_backlinks","domain"),
        rows("bing_contact_attempts","domain,outcome,completed_at,facebook_url,failure_detail","domain"),
      ]) as Record<string,unknown>[][];
      const byDomain=new Map(attempts.map(a=>[a.domain,a]));
      return ok({domains:domains.map(d=>({...d,contact_discovery:byDomain.get(d.domain)||null}))});
    }
    if (op === "load") {
      const [
        s,
        orgs,
        candidates,
        messages,
        links,
        blocked,
        partners,
        templates,
        testHistory,
        dashboardCounts,
        unreviewedDomains,
        heldDomains,
      ] = await Promise.all([
        settings(),
        rows(
          "organizations",
          "id,organization_name,organization_type,city,state,website_url,status,contact_email,contact_name,contact_source_url,contact_verified_at,review_version,review_state,draft_subject,draft_body,relevance_reason,resource_page_url,followup_due_at,manual_followup_date,manual_followup_group",
        ),
        rows(
          "research_candidates",
          "id,organization_name,organization_type,city,state,website_url,status,research_error,qualification_reason:qualification_result->>reason,candidate_updated_at:updated_at,source_provenance",
        ),
        rows(
          "correspondence",
          "id,organization_id,to_email,direction,email_type,response_category,status,delivery_state,bulko_event,delivery_confirmed_at,subject,body,sent_at,received_at,created_at,error_message",
        ),
        rows(
          "backlinks",
          "id,organization_id,source_url,destination_url,status,last_checked_at,permission_until,check_permission,first_verified_at,last_seen_at,removed_at,check_history,check_note,check_version",
        ),
        rows(
          "suppressions",
          "id,email_address,organization_id,reason,created_at",
        ),
        rows(
          "partners",
          "id,name,category,website,description,city,state,published,version",
        ),
        db
          .from("outreach_templates")
          .select("organization_type,email_type,body_template,subject_template")
          .not("approved_at", "is", null)
          .eq("active", true),
        rows("test_messages", "id,recipient,subject,status,created_at,accepted_at,delivery_confirmed_at,bulko_event"),
        db.rpc("outreach_dashboard_counts"),
        db.from("outreach_competitor_domains")
          .select("domain", { head: true, count: "exact" })
          .eq("status", "pending"),
        db.from("outreach_competitor_domains")
          .select("domain", { head: true, count: "exact" })
          .in("status", ["needs_review", "deferred"]),
      ]);
      if (s.error || templates.error) throw Error();
      const annotatedCandidates=(candidates as (Row & {source_provenance:unknown})[]).map(({source_provenance,...candidate})=>({...candidate,manual_research:manualResearchFromProvenance(source_provenance)}));
      const delivery = withDeliveryStatuses(orgs as Row[], annotatedCandidates, messages as Message[]);
      // Keep historical recipient addresses server-side; only return derived labels.
      const publicMessages = (messages as Message[]).map((m) => { const copy = { ...m }; delete copy.to_email; return copy; });
      return ok({
        dashboardCounts: dashboardCounts.error ? null : dashboardCounts.data,
        domainQueue:
          unreviewedDomains.error || heldDomains.error ||
          unreviewedDomains.count === null || heldDomains.count === null
            ? null
            : { unreviewed: unreviewedDomains.count, on_hold: heldDomains.count },
        settings: {
          ...s.data,
          bulko_configured:
            process.env.VERCEL_ENV === "production" &&
            !!process.env.BULKO_WEBHOOK_SECRET?.trim().startsWith("whsec_"),
        },
        orgs: delivery.orgs,
        candidates: delivery.candidates,
        messages: publicMessages,
        links,
        blocked,
        partners,
        templates: templates.data,
        testRecipients: smtpConfigured() && process.env.BULKO_WEBHOOK_SECRET?.trim().startsWith("whsec_") ? testRecipients() : [],
        testHistory,
      });
    }
    if (op === "testSend") {
      const recipient = testRecipients().find((item) => item.key === b.recipient);
      if (!recipient || !smtpConfigured() ||
          !process.env.BULKO_WEBHOOK_SECRET?.trim().startsWith("whsec_"))
        return fail("Test destination or production SMTP configuration unavailable.", 503);
      if (!uuid(b.requestId)) return invalid();
      const { data: reserved, error: reserveError } = await db.rpc("outreach_reserve_test", {
        mid: b.requestId,
        destination: recipient.address,
        title: TEST_SUBJECT,
        actor: auth.user.id,
      });
      if (reserveError) return fail("Unable to record test. No email sent.", 503);
      if (reserved !== "reserved")
        return fail("Test not sent: sending must be paused, address must not be suppressed, and test limits must permit a new message.", 409);
      let outcome = "uncertain";
      try {
        outcome = await submitOutreach({ id: b.requestId, to: recipient.address, subject: TEST_SUBJECT, text: TEST_BODY })
          ? "queued" : "failed";
      } catch {
        // SMTP may have accepted before a disconnect; never retry automatically.
      }
      const { error: finishError } = await db.rpc("outreach_finish_test", {
        mid: b.requestId, outcome,
      });
      if (finishError)
        return fail("Test submission outcome could not be saved. Check Test Email history before trying again.", 503);
      return ok({ status: outcome });
    }
    const change = async (p: unknown) => {
      const { error } = await db.rpc("outreach_admin_change", {
        op,
        p,
        actor: auth.user.id,
      });
      if (!error) return ok();
      if (error.code === "23505")
        return fail(
          "This website or email already belongs to an organization.",
          409,
        );
      if (error.message === "Historical domain mismatch")
        return fail("Use the original organization's website domain when updating historical contacts.", 409);
      if (error.message === "Suppressed")
        return fail("This address or organization is suppressed.", 409);
      if (error.message === "Not eligible")
        return fail(
          "Verify each contact and complete the letter before approving.",
          409,
        );
      return conflict();
    };
    const field = (name: string, n = 300) =>
      typeof b[name] === "string" && b[name].length <= n ? b[name].trim() : "";
    const address = field("email").toLowerCase();
    if (op === "partnerSave") {
      const name = field("name", 150),
        city = field("city", 100),
        state = field("state", 2),
        category = field("category"),
        description = field("description", 500),
        website = partnerWebsite(field("website", 2048));
      if (
        !name ||
        !city ||
        !states.includes(state) ||
        !categories.includes(category) ||
        !description ||
        !website
      )
        return fail(
          "Complete all listing fields and use a public HTTPS website.",
        );
      const record = { name, city, state, category, website, description };
      if (b.id !== undefined && (!uuid(b.id) || !uuid(b.version)))
        return invalid();
      const table = db.from("outreach_partners");
      const action =
        b.id === undefined
          ? table.insert({ ...record, published: false })
          : table
              .update({ ...record, version: crypto.randomUUID() })
              .eq("id", b.id)
              .eq("version", b.version);
      const { error } = await action.select("id").single();
      if (error?.code === "23505")
        return fail("This organization is already listed in that city.", 409);
      return error ? conflict() : ok();
    }
    if (op === "partnerVisibility" || op === "partnerRemove") {
      if (
        !uuid(b.id) ||
        !uuid(b.version) ||
        (op === "partnerVisibility" && typeof b.published !== "boolean")
      )
        return invalid();
      const table = db.from("outreach_partners");
      const action =
        op === "partnerRemove"
          ? table.delete().eq("published", false)
          : table.update({
              published: b.published,
              version: crypto.randomUUID(),
            });
      const { error } = await action
        .eq("id", b.id)
        .eq("version", b.version)
        .select("id")
        .single();
      return error ? conflict() : ok();
    }
    if (op === "saveHistoricalContact") {
      // Preview deployments may display this form, but must not edit live contact records.
      if (process.env.VERCEL_ENV !== "production")
        return fail("Preview only: contact details have not been changed.", 409);
      const state = field("state"),
        website = web(field("website", 2048)),
        source = web(field("source", 2048));
      if (!uuid(b.id) || !uuid(b.version) || !states.includes(state) ||
          !website || !source || !email(address) || typeof b.verified !== "boolean")
        return invalid();
      return await change({
        id: b.id, version: b.version, state, website, source,
        domain: new URL(website).hostname.toLowerCase().replace(/^www\./, ""),
        email: address, verified: b.verified,
        city: field("city"), contact: field("contact"),
      });
    }
    if (op === "saveResearchDetails") {
      if (!uuid(b.id) || typeof b.version !== "string" || !Number.isFinite(Date.parse(b.version))) return invalid();
      const name=field("name",150),category=field("category"),state=field("state",2);
      const websiteRaw=field("website",2048), sourceRaw=field("source",2048), facebookRaw=field("facebook",2048);
      const website=websiteRaw ? web(websiteRaw) : "", source=sourceRaw ? web(sourceRaw) : "", facebook=facebookRaw ? web(facebookRaw) : "";
      if(!name || !categories.includes(category) || (state && !states.includes(state)) ||
        (websiteRaw && !website) || (sourceRaw && !source) || (facebookRaw && (!facebook || !["facebook.com","www.facebook.com","m.facebook.com"].includes(new URL(facebook).hostname.toLowerCase()))) ||
        (address && !email(address))) return invalid();
      const {data: current,error: readError}=await db.from("outreach_research_candidates")
        .select("source_provenance,updated_at").eq("id",b.id).maybeSingle();
      if(readError || !current || current.updated_at!==b.version) return conflict();
      const prior=current.source_provenance;
      if(prior!==null && typeof prior!=="object") return conflict();
      const manual_research={name,category,state,city:field("city",100),website,email:address,source,facebook,contact:field("contact",120),notes:field("notes",2000)};
      // Only research annotations. Do not modify canonical source identity, existing
      // qualifications, approval status, suppression or correspondence.
      const {data,error}=await db.from("outreach_research_candidates")
        .update({source_provenance:withManualResearchProvenance(prior,manual_research),updated_at:new Date().toISOString()})
        .eq("id",b.id).eq("updated_at",b.version).select("id").maybeSingle();
      if(error || !data) return conflict();
      return ok();
    }
    if (op === "reopenCandidate") {
      if (!uuid(b.id)) return invalid();
      // Admin-only, manual review only. Keep the original research error and
      // qualification evidence; never approve, promote or remove suppressions.
      const { data, error } = await db.from("outreach_research_candidates")
        .update({ status: "needs_review", updated_at: new Date().toISOString(), last_researched_at: new Date().toISOString() })
        .eq("id", b.id).eq("status", "rejected").eq("country", "US")
        .select("id").maybeSingle();
      if (error || !data) return conflict();
      return ok();
    }
    if (op === "addManualProspect") {
      // Only new, manually verified contacts. No discovery job or email submission.
      if (process.env.VERCEL_ENV !== "production")
        return fail("Preview only: no prospect has been added.", 409);
      const name=field("name",180), category=field("category"), state=field("state",2);
      const website=web(field("website",2048)), source=web(field("source",2048));
      if (!name || !categories.includes(category) || !states.includes(state) ||
          !website || !source || !email(address) || b.verified!==true || b.id || b.candidate)
        return invalid();
      const websiteHost=new URL(website).hostname.toLowerCase().replace(/^www\./,""),
        sourceHost=new URL(source).hostname.toLowerCase().replace(/^www\./,"");
      if (new URL(website).port || new URL(source).port ||
          (websiteHost!==sourceHost && !["facebook.com","m.facebook.com"].includes(sourceHost)))
        return fail("Use a published contact on the official website or official Facebook page.");
      const {data,error}=await db.rpc("outreach_add_verified_manual_prospect",{
        p:{name,category,state,website,source,email:address,verified:true,
          city:field("city",120),contact:field("contact",120),reason:field("reason",2000)},
        actor:auth.user.id,
      });
      if(error) {
        if(error.message==="Automatic approval disabled")
          return fail("Automatic approval is off. No prospect has been added.",409);
        if(error.message==="Existing or excluded" || error.code==="23505")
          return fail("This organization or address already exists, was contacted, or is excluded.",409);
        return fail("The prospect could not be approved. Confirm the business contact and active letter templates.",409);
      }
      if(!uuid(data)) return fail("The result could not be confirmed. Refresh before trying again.",503);
      return ok({id:data,status:"approved"});
    }
    if (op === "save") {
      const name = field("name"),
        category = field("category"),
        state = field("state"),
        website = web(field("website", 2048)),
        source = web(field("source", 2048)),
        subject = field("subject"),
        body = field("body", 20000);
      if (
        !name ||
        !categories.includes(category) ||
        !states.includes(state) ||
        !website ||
        !source ||
        !email(address) ||
        !subject ||
        /[\r\n]/.test(subject) ||
        !body ||
        (b.id && (!uuid(b.id) || !uuid(b.version))) ||
        (b.candidate && !uuid(b.candidate)) ||
        (b.id && b.candidate)
      )
        return invalid();
      return await change({
        id: b.id || null,
        version: b.version || null,
        candidate: b.candidate || null,
        name,
        category,
        state,
        website,
        source,
        subject,
        body,
        email: address,
        verified: b.verified === true,
        domain: new URL(website).hostname.toLowerCase().replace(/^www\./, ""),
        city: field("city"),
        contact: field("contact"),
        reason: field("reason", 2000),
      });
    }
    if (["approve", "reject", "rejectCandidates"].includes(op)) {
      if (
        !Array.isArray(b.items) ||
        !b.items.length ||
        b.items.length > 100 ||
        !b.items.every(
          (i: { id: string; version: string }) =>
            uuid(i.id) && (op === "rejectCandidates" || uuid(i.version)),
        )
      )
        return invalid();
      return await change({ items: b.items });
    }
    if (op === "suppress") {
      if (!email(address) || !field("reason")) return invalid();
      return await change({ email: address, reason: field("reason") });
    }
    if (op === "logSent") {
      const sent = Date.parse(b.sent);
      if (
        !uuid(b.id) ||
        !uuid(b.version) ||
        !Number.isFinite(sent) ||
        sent > Date.now() ||
        !["queued", "delivered", "accepted"].includes(b.status)
      )
        return invalid();
      return await change({
        id: b.id,
        version: b.version,
        sent: new Date(sent).toISOString(),
        status: b.status === "accepted" ? null : b.status,
      });
    }
    if (op === "link") {
      const source_url = web(field("source", 2048)),
        destination_url = web(field("target", 2048));
      if (
        !uuid(b.org) ||
        !source_url ||
        !destination_url ||
        !["myememorial.com", "www.myememorial.com"].includes(
          new URL(destination_url).hostname,
        )
      )
        return invalid();
      const { error } = await db.from("outreach_backlinks").insert({
        organization_id: b.org,
        source_url,
        destination_url,
        status: "unverified",
      });
      return error
        ? fail(
            "Check the organization and make sure this link is not already recorded.",
          )
        : ok();
    }
    if (op === "monitorLink") {
      if (!uuid(b.id) || !uuid(b.version)) return invalid();
      const basis = field("basis");
      if (
        ![
          "off",
          "owned_website",
          "terms_explicitly_allow",
          "written_permission",
        ].includes(basis)
      )
        return invalid();
      let until: string | null = null;
      if (basis !== "off") {
        const end = Date.parse(field("until") + "T00:00:00Z");
        if (
          !Number.isFinite(end) ||
          end <= Date.now() ||
          end > Date.now() + 366 * 86400000
        )
          return fail("Choose an expiry date within the next year.");
        until = new Date(end).toISOString();
        const { data: link } = await db
          .from("outreach_backlinks")
          .select("source_url,organization_id")
          .eq("id", b.id)
          .single();
        if (!link) return conflict();
        const { data: org } = await db
          .from("outreach_organizations")
          .select("website_url")
          .eq("id", link.organization_id)
          .single();
        const { allowedPage } =
          await import("../../../../lib/outreach/backlinks");
        if (
          !org ||
          !web(org.website_url) ||
          !allowedPage(link.source_url, org.website_url)
        )
          return fail("Use an HTTPS page on the organization's website.");
      }
      const res = await db
        .from("outreach_backlinks")
        .update({
          check_permission: basis === "off" ? null : basis,
          permission_until: until,
          missing_once: false,
        })
        .eq("id", b.id)
        .eq("check_version", b.version)
        .select("id")
        .single();
      return res.error ? conflict() : ok();
    }
    if (op === "checkLink") {
      if (
        !uuid(b.id) ||
        !["active", "removed", "inaccessible"].includes(b.status)
      )
        return invalid();
      const now = new Date().toISOString();
      const { data } = await db
        .from("outreach_backlinks")
        .select("first_verified_at")
        .eq("id", b.id)
        .single();
      if (!data) return conflict();
      const res = await db
        .from("outreach_backlinks")
        .update({
          last_checked_at: now,
          missing_once: false,
          check_note: "Manual check",
          status: b.status,
          ...(b.status === "active" && !data.first_verified_at
            ? { first_verified_at: now }
            : {}),
        })
        .eq("id", b.id)
        .select("id")
        .single();
      return res.error ? conflict() : ok();
    }
    if (op === "delivery") {
      if (
        !uuid(b.id) ||
        !["queued", "delivered", "bounced", "failed"].includes(b.status)
      )
        return invalid();
      const res = await db
        .from("outreach_correspondence")
        .update({
          delivery_state: b.status,
          updated_at: new Date().toISOString(),
        })
        .eq("direction", "outgoing")
        .eq("status", "accepted")
        .is("bulko_event", null)
        .eq("id", b.id)
        .select("id")
        .single();
      return res.error ? conflict() : ok();
    }
    if (op === "reply") {
      if (!uuid(b.org) || !field("body", 20000)) return invalid();
      const { data } = await db
        .from("outreach_organizations")
        .select("contact_email")
        .eq("id", b.org)
        .single();
      if (!data?.contact_email) return invalid();
      const res = await db.from("outreach_correspondence").insert({
        organization_id: b.org,
        direction: "incoming",
        email_type: "reply",
        from_email: data.contact_email,
        to_email: "info@myememorial.com",
        status: "received",
        body: field("body", 20000),
        received_at: new Date().toISOString(),
      });
      return res.error ? conflict() : ok();
    }
    if (op === "automaticApproval") {
      if (typeof b.value !== "boolean" || typeof b.version !== "string")
        return invalid();
      const res = await db
        .from("outreach_settings")
        .update({ auto_approve: b.value, updated_at: new Date().toISOString() })
        .eq("id", 1)
        .eq("updated_at", b.version)
        .select("id")
        .single();
      return res.error ? conflict() : ok();
    }
    if (op === "pause" || op === "stopOutreach") {
      const res = await db
        .from("outreach_settings")
        .update({
          enabled: false,
          ...(op === "stopOutreach" ? { auto_approve: false } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1)
        .select("id")
        .single();
      return res.error ? conflict() : ok();
    }
    if (op === "settings") {
      const { data: s } = await settings();
      if (!s || s.updated_at !== b.version) return conflict();
      const geo = s.research_geography;
      const nationwide = typeof geo.nationwide_pool_start === "string";
      const keys = Object.keys(geo.totals);
      if (
        !Number.isInteger(b.limit) ||
        b.limit < 0 ||
        b.limit > 10 ||
        (!nationwide && (
          !b.totals ||
          keys.some((k) => !Number.isInteger(b.totals[k]) || b.totals[k] < 0) ||
          keys.reduce((sum, k) => sum + b.totals[k], 0) !== 100
        ))
      )
        return invalid();
      const totals = nationwide ? geo.totals : Object.fromEntries(
        keys.map((k) => [k, Number(b.totals[k])]),
      );
      const res = await db
        .from("outreach_settings")
        .update({
          daily_new_limit: b.limit,
          research_geography: nationwide ? geo : { ...geo, totals, weeks: allocate(totals) },
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1)
        .eq("updated_at", s.updated_at)
        .select("id")
        .single();
      return res.error ? conflict() : ok();
    }
    return fail("Unknown action.");
  } catch {
    return fail(
      "Unable to complete the outreach request. Check the records and refresh.",
      500,
    );
  }
}

