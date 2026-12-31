# Indexed contact search pilot — December 31, 2026

**Disabled by default.** Existing Vercel hourly GET, qualification, and sender cadence remain unchanged. The earlier intake POST and independent queue status read remain intact.

## Provider
Exa Starter: https://exa.ai/pricing/ and https://exa.ai/docs/admin/billing. As reviewed today, $10 recurring free credits, no payment method, prepaid account rejects exhausted credits with 402. Use a dedicated Starter account/key (no payment card, purchased credits, or auto-recharge); review applicable terms at https://exa.ai/assets/Exa_Labs_Terms_of_Service.pdf and publisher terms. Exa's enrichment documentation describes company research for outreach: https://exa.ai/blog/best-enrichment-apis. This pilot uses only organizational domains, not personal name, patient or family searches.

Lite search per https://exa.ai/docs/search/quickstart is cache-only, five results per request, text capped at 8,000 characters. No live crawl, extraction, agent, contacts enrichment, fallback, or paid top-up. Cap: two confirmed unique claims per UTC hour, max 1,488 searches / 31-day month (about $5.95 of credits at reviewed $4/1,000 Lite searches). Provider quota/denial stops for the rest of the UTC month. No retry within a run. Use a dedicated key with a provider budget below free allocation.

## Release gates
1. Owner creates Exa Starter account and adds dedicated secret EXA_API_KEY in Vercel production (never paste in chat, repository or public env). No payment method, auto-recharge or paid subscription.
2. Confirm preview and production build. Do not set OUTREACH_INDEXED_SEARCH_PERMISSION_CONFIRMED=true until Exa confirms in writing that the Starter plan permits cached Lite Search for organizational-role contact discovery, retaining derived email/URL facts, and the proposed backlink outreach use (the standard terms include broad automated collection and copying restrictions). Do not enable OUTREACH_INDEXED_SEARCH_ENABLED until the free account, key and permission are verified and the owner authorizes the live pilot.
3. Once enabled, examine indexed research event and actual attempts in Supabase. Each result is a possible organizational mailbox, **not verified**. No raw page text, contact names or email addresses are logged. Source URL and same-domain organization-role mailbox live in restricted table. Existing candidate domains, access holds, unrelated source URLs, personal/obituary/clinical context, and multiple ambiguous mailboxes are excluded or held. Indexed text can be stale and incomplete; source terms, eligibility and U.S. identity must still be verified before any letter is approved. 
4. Owner-reviewed lead can be submitted using private invoker `outreach_research.queue_reviewed_indexed_lead(uuid,jsonb,jsonb)` with actual verified evidence: checks source/mailbox against staged lead, stale competitor record, verified and terms_checked flags, then inserts into the same verified intake queue. Restricted existing processor still performs all checks and approvals. No auto-approval from indexed search alone. No new direct sending route. Automated evidence review is not implemented.
5. Current migrations applied in Supabase: outreach_indexed_lead_attempts, reviewed_indexed_lead_intake_bridge. Reproduction DDL is recorded below; do not reapply to production. Rollback-only controlled tests: unverified lead rejected, reviewed synthetic lead approved, no fixture remains.

## SQL (migration record)

```sql
create table public.outreach_indexed_lead_attempts (
  id uuid primary key,
  domain text not null unique check (length(domain)<=253 and domain ~ '^[a-z0-9.-]+[.][a-z]{2,}$'),
  expected_status text not null check (expected_status in ('pending','needs_review','deferred')),
  expected_checked_at timestamptz,
  hour_slot timestamptz not null check (hour_slot=date_trunc('hour',hour_slot)),
  slot smallint not null check (slot between 1 and 2),
  started_at timestamptz not null default now(),
  outcome text not null default 'started' check (outcome in ('started','lead_needs_verification','no_public_role_lead','ambiguous_lead','provider_unavailable','provider_quota','provider_denied','malformed_response')),
  source_url text,
  mailbox text,
  completed_at timestamptz,
  unique(hour_slot,slot),
  check ((outcome='started')=(completed_at is null)),
  check ((outcome='lead_needs_verification' and source_url is not null and mailbox is not null and length(source_url)<=1500
    and source_url ~ '^https://[a-zA-Z0-9.-]+/[^[:space:]@]*$'
    and regexp_replace(lower(split_part(source_url,'/',3)),'^www[.]','')=domain
    and split_part(mailbox,'@',2)=domain
    and split_part(mailbox,'@',1) in ('info','office','admin','administration','marketing','communications','communityrelations','partnerships','outreach','publicrelations','media','contact','contactus','hello','general','business')
    and mailbox=split_part(mailbox,'@',1)||'@'||domain)
    or (outcome<>'lead_needs_verification' and source_url is null and mailbox is null))
);
alter table public.outreach_indexed_lead_attempts enable row level security;
revoke all on public.outreach_indexed_lead_attempts from public, anon, authenticated, service_role;
grant insert(id,domain,expected_status,expected_checked_at,hour_slot,slot) on public.outreach_indexed_lead_attempts to service_role;
grant select(id,domain,hour_slot,slot,outcome,started_at,completed_at) on public.outreach_indexed_lead_attempts to service_role;
grant update(outcome,source_url,mailbox,completed_at) on public.outreach_indexed_lead_attempts to service_role;
create policy indexed_leads_service_insert on public.outreach_indexed_lead_attempts for insert to service_role with check (true);
create policy indexed_leads_service_select on public.outreach_indexed_lead_attempts for select to service_role using (true);
create policy indexed_leads_service_update on public.outreach_indexed_lead_attempts for update to service_role using (outcome='started') with check (outcome<>'started');
comment on table public.outreach_indexed_lead_attempts is 'Exa cached indexed leads; explicitly unverified; never email or approve based solely on this table. Two claims per UTC hour; separate verified intake required.';

create function outreach_research.queue_reviewed_indexed_lead(p_id uuid,p_prospect jsonb,p_evidence jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare lead public.outreach_indexed_lead_attempts%rowtype; cid uuid:=gen_random_uuid();
begin
 select * into lead from public.outreach_indexed_lead_attempts where id=p_id and outcome='lead_needs_verification' for update;
 if not found or lead.completed_at<now()-interval '7 days' then return jsonb_build_object('saved',false,'reason','missing_or_stale_lead');end if;
 if p_prospect->'checked' is distinct from 'true'::jsonb or p_evidence->'verified' is distinct from 'true'::jsonb or p_evidence->'terms_checked' is distinct from 'true'::jsonb
   or p_evidence->>'email' is distinct from lead.mailbox or p_evidence->>'contact_url' is distinct from lead.source_url
   or outreach_research.domain_of(p_prospect->>'website') is distinct from lead.domain or p_evidence->>'website' is distinct from p_prospect->>'website'
   or p_prospect->>'source' is distinct from p_evidence->>'identity_url' or p_prospect->>'evidence' is distinct from p_evidence->>'relevance_url'
   then return jsonb_build_object('saved',false,'reason','review_required_or_evidence_mismatch'); end if;
 if not exists(select 1 from public.outreach_competitor_domains d where d.domain=lead.domain and d.status=lead.expected_status and d.checked_at is not distinct from lead.expected_checked_at and (d.everloved_backlinks>0 or d.forevermissed_backlinks>0)) then return jsonb_build_object('saved',false,'reason','stale_competitor'); end if;
 insert into public.outreach_verified_intake(id,domain,expected_status,expected_checked_at,prospect,evidence) values(cid,lead.domain,lead.expected_status,lead.expected_checked_at,p_prospect,p_evidence)
 on conflict do nothing;
 if not found then return jsonb_build_object('saved',false,'reason','already_queued');end if;
 return jsonb_build_object('saved',true,'id',cid);
end $$;
revoke all on function outreach_research.queue_reviewed_indexed_lead(uuid,jsonb,jsonb) from public,anon,authenticated,service_role;
comment on function outreach_research.queue_reviewed_indexed_lead(uuid,jsonb,jsonb) is 'Owner-only handoff after actual independent review of indexed lead. Never interpret discovery output as verified evidence; existing intake processor still applies all safeguards.';

```
