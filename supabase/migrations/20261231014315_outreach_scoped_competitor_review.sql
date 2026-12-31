-- Narrow, write-only business operation for one explicitly reviewed domain.
-- It never sends outreach, approves contacts, changes settings or clears holds.
create or replace function outreach_research.record_competitor_needs_review(
  p_domain text, p_expected_status text, p_expected_checked_at timestamptz, p_reason text
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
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
  if d.status='needs_review' and coalesce(d.research_note,'') like '%relevance-first reassessment:%' then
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
$$;
revoke all on function outreach_research.record_competitor_needs_review(text,text,timestamptz,text) from public,anon,authenticated,service_role;

-- Transactional smoke test: record a purely synthetic non-contact decision,
-- verify stale and protected records cannot be overwritten, then roll it back.
do $test$
declare
  test_domain text:='review-fixture-'||replace(gen_random_uuid()::text,'-','')||'.invalid';
  held_domain text:='held-fixture-'||replace(gen_random_uuid()::text,'-','')||'.invalid';
  result jsonb;
  reserve_before integer:=outreach_research.reserve_count();
begin
  begin
    insert into public.outreach_competitor_domains(domain,website_url,source_label,status,research_note)
      values(test_domain,'https://'||test_domain||'/','synthetic test','pending','Prior note must remain.'),
            (held_domain,'https://'||held_domain||'/','synthetic test','needs_review','Permission hold; do not retry.');
    result:=outreach_research.record_competitor_needs_review(test_domain,'pending',null,'No verified operator or contact evidence.');
    if result->>'saved' is distinct from 'true' or not exists(select 1 from public.outreach_competitor_domains where domain=test_domain and status='needs_review' and checked_at is not null and research_note like 'Prior note must remain.%relevance-first reassessment:%') then
      raise exception 'Scoped review save assertion failed';
    end if;
    if outreach_research.record_competitor_needs_review(test_domain,'pending',null,'Second attempt should not overwrite the original.') ->>'reason' is distinct from 'stale_or_unavailable'
      or outreach_research.record_competitor_needs_review(held_domain,'needs_review',null,'Do not reopen this protected synthetic domain.') ->>'reason' is distinct from 'existing_permission_or_job_hold'
      or outreach_research.reserve_count()<>reserve_before then raise exception 'Scoped review safety assertion failed'; end if;
    raise exception using errcode='PZ002',message='Rollback synthetic review tests';
  exception when sqlstate 'PZ002' then null;
  end;
  if exists(select 1 from public.outreach_competitor_domains where domain in (test_domain,held_domain)) then
    raise exception 'Synthetic review fixture rollback failed';
  end if;
end;
$test$;
