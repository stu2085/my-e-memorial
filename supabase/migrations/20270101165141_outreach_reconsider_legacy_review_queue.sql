-- One reconsideration of the old reviewed domain backlog under the updated rules.
-- Cutoff is midnight Eastern on 2027-01-01; a confirmed new assessment advances checked_at.
-- Existing permissions, candidate records, correspondence, settings and history are unchanged.
CREATE OR REPLACE FUNCTION outreach_research.due_competitor_domains(p_limit integer DEFAULT 5)
 RETURNS TABLE(domain text, website_url text, everloved_backlinks integer, forevermissed_backlinks integer, additional_competitors jsonb, status text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select d.domain,d.website_url,d.everloved_backlinks,d.forevermissed_backlinks,d.additional_competitors,d.status
 from public.outreach_competitor_domains d
 where (
   d.status='pending'
   or (d.status='needs_review' and d.checked_at < timestamptz '2027-01-01 05:00:00+00')
   or (d.status='deferred' and d.checked_at<now()-interval '7 days')
 )
 and (d.everloved_backlinks>0 or d.forevermissed_backlinks>0 or coalesce(d.additional_competitors,'{}'::jsonb) <> '{}'::jsonb)
 and coalesce(d.research_note,'') !~* '(permission|robot|blocked|restriction|security challenge|no.solicit|terms|do not bypass|do not retry|captcha|cloudflare|mask(ed|s|ing)|obfuscat|protected form|no further access|access denied|automated access)'
 and not exists(select 1 from public.outreach_research_candidates c where outreach_research.domain_of(c.website_url)=d.domain)
 and not exists(select 1 from public.outreach_organizations o where outreach_research.domain_of(o.website_url)=d.domain)
 and not exists(select 1 from public.outreach_verified_intake i where i.domain=d.domain and i.status='queued')
 order by case
   when d.domain ~* '(hospice|bereav|grief|genealog|history|historic|heritage|ancestr|familytree|archives|library|museum|roots|palliative)' then 1
   when d.domain ~* '(funeral|cemet|mortuar|cremat|memorial|senior|aging|assistedliving|nursinghome|family|community|society|support|care)' then 2
   when d.domain ~* '\.(org|edu|gov)$' then 3
   else 4
 end,
 (d.everloved_backlinks>0 and d.forevermissed_backlinks>0) desc,
 (d.everloved_backlinks::bigint+d.forevermissed_backlinks::bigint) desc,d.domain
 limit greatest(0,least(coalesce(p_limit,5),10));
$function$;

CREATE OR REPLACE FUNCTION outreach_research.record_competitor_needs_review(p_domain text, p_expected_status text, p_expected_checked_at timestamp with time zone, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  d public.outreach_competitor_domains%rowtype;
begin
  if p_domain is null or p_domain !~ '^[a-z0-9.-]+[.][a-z]{2,}$'
     or coalesce(p_expected_status,'') not in ('pending','needs_review','deferred')
     or coalesce(length(trim(p_reason)),0) not between 20 and 500
     or p_reason ~ '[[:cntrl:]@]' then
    return jsonb_build_object('saved',false,'reason','invalid_input');
  end if;
  select * into d from public.outreach_competitor_domains x where x.domain=p_domain for update;
  if not found or d.status is distinct from p_expected_status or d.checked_at is distinct from p_expected_checked_at then
    return jsonb_build_object('saved',false,'reason','stale_or_unavailable');
  end if;
  if coalesce(d.research_note,'') ~* '(permission|robot|blocked|restriction|security challenge|no.solicit|terms|do not bypass|do not retry|captcha|cloudflare|mask(ed|s|ing)|obfuscat|protected form|no further access|access denied|automated access)'
    or exists(select 1 from public.outreach_research_candidates c left join outreach_research.qualification_jobs j on j.candidate_id=c.id
      where outreach_research.domain_of(c.website_url)=p_domain and (outreach_research.has_permission_hold(c.research_error,c.qualification_result) or j.state='held')) then
    return jsonb_build_object('saved',false,'reason','existing_permission_or_job_hold');
  end if;
  if d.status='needs_review' and (d.checked_at is null or d.checked_at >= timestamptz '2027-01-01 05:00:00+00') then
    return jsonb_build_object('saved',false,'reason','already_reassessed');
  end if;
  if d.status='deferred' and (d.checked_at is null or d.checked_at>=now()-interval '7 days') then
    return jsonb_build_object('saved',false,'reason','deferred_not_due');
  end if;
  update public.outreach_competitor_domains x
    set status='needs_review',checked_at=now(),
      research_note=concat_ws(E'\n',nullif(d.research_note,''),(now() at time zone 'America/New_York')::date::text||' relevance-first reassessment: '||trim(p_reason))
    where x.domain=p_domain and x.status=p_expected_status and x.checked_at is not distinct from p_expected_checked_at
    returning * into d;
  if not found then return jsonb_build_object('saved',false,'reason','stale_or_unavailable'); end if;
  return jsonb_build_object('saved',true,'domain',d.domain,'status',d.status,'checked_at',d.checked_at,'reserve',outreach_research.reserve_count());
end;
$function$;
