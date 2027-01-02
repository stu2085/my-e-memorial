-- One actual requalification only for a confirmed US business whose trace
-- establishes that location data was present before the corrected name parser.
alter table public.outreach_bing_contact_attempts
 drop constraint outreach_bing_contact_attempts_attempt_count_check,
 add constraint outreach_bing_contact_attempts_attempt_count_check check (attempt_count between 1 and 5);
CREATE OR REPLACE FUNCTION public.outreach_claim_discovery_batch(p_limit integer DEFAULT 4)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  settings public.outreach_settings%rowtype;
  reserve integer; queued integer; active_claims integer; capacity integer; picked jsonb; attempt record;
  raw_limit integer:=least(4,greatest(0,coalesce(p_limit,0)));
begin
  select * into strict settings from public.outreach_settings where id=1 for update;
  reserve:=(public.outreach_dashboard_counts()->>'approved_remaining')::integer;
  select count(*) into queued from public.outreach_verified_intake where status='queued';
  if not settings.auto_approve then return jsonb_build_object('status','autoapproval_disabled','reserve',reserve,'target',settings.research_target_reserve,'queued',queued,'rows','[]'::jsonb); end if;
  if reserve>=settings.research_target_reserve then return jsonb_build_object('status','reserve_full','reserve',reserve,'target',settings.research_target_reserve,'queued',queued,'rows','[]'::jsonb); end if;
  select count(*) into active_claims from public.outreach_bing_contact_attempts where outcome='started' and started_at>=now()-interval '20 minutes';
  capacity:=least(raw_limit,greatest(0,settings.research_target_reserve-reserve-queued-active_claims));
  if capacity=0 then return jsonb_build_object('status','waiting_for_intake','reserve',reserve,'target',settings.research_target_reserve,'queued',queued,'rows','[]'::jsonb); end if;
  picked:='[]'::jsonb;
  for attempt in
    select d.domain,d.website_url,d.status,d.checked_at,d.research_note,d.everloved_backlinks,d.forevermissed_backlinks,a.attempt_count,
      (case when d.domain ~* '(funeral|cremat|hospice|grief|bereav|memorial|genealog|senior|cemeter|mortuar|historical|familyhistory|retirement)' then 2 when coalesce(d.research_note,'') ~* '(^|[.!?:][[:space:]]*)(relevant|confirmed relevant|official)[[:space:]].{0,65}(funeral home|mortuary|hospice|grief support|genealogical society|senior living|cremation service|memorial resource)' then 1 else 0 end) as relevance_hint
    from public.outreach_competitor_domains d left join public.outreach_bing_contact_attempts a using(domain)
    where (d.status='pending' or (d.status='needs_review' and d.checked_at<'2027-01-01 05:00+00'::timestamptz
      and (d.domain ~* '(funeral|cremat|hospice|grief|bereav|memorial|genealog|senior|cemeter|mortuar|historical|familyhistory|retirement)'
        or coalesce(d.research_note,'') ~* '(^|[.!?:][[:space:]]*)(relevant|confirmed relevant|official)[[:space:]].{0,65}(funeral home|mortuary|hospice|grief support|genealogical society|senior living|cremation service|memorial resource)')))
      and d.domain ~ '^[a-z0-9.-]+[.][a-z]{2,}$' and d.domain !~ '[.](invalid|test|example|localhost)$'
      and (d.everloved_backlinks>0 or d.forevermissed_backlinks>0)
      and coalesce(d.research_note,'') !~* '(permission|robot|blocked|restriction|security challenge|no.solicit|terms|do not bypass|do not retry|captcha|cloudflare|mask(ed|s|ing)|obfuscat|protected form|no further access|access denied|automated access|do not contact|do not.{0,80}initiate contact|do not use legacy mailbox|individual obituary|family obituary|personal mailbox)'
      and not exists(select 1 from public.outreach_organizations o where lower(o.website_domain)=d.domain)
      and not exists(select 1 from public.outreach_research_candidates c where lower(regexp_replace(split_part(c.website_url,'/',3),'^www[.]',''))=d.domain)
      and not exists(select 1 from public.outreach_verified_intake q where q.domain=d.domain)
      and not exists(select 1 from public.outreach_suppressions s where split_part(lower(trim(s.email_address)),'@',2)=d.domain)
      and not exists(select 1 from public.outreach_correspondence c where split_part(lower(trim(case when c.direction='outgoing' then c.to_email else c.from_email end)),'@',2)=d.domain)
      and (a.domain is null
      or (a.attempt_count=4 and a.outcome='identity_unconfirmed'
        and a.failure_detail='relevance_confirmed_identity_unverified'
        and exists(select 1 from jsonb_array_elements(a.attempt_history) h
          where h->>'diagnostic'='identity_reader_trace_20270102_v1' and h->>'stage'='completed'
          and h->'result'->>'geography'='us'
          and exists(select 1 from jsonb_array_elements(case when jsonb_typeof(h->'trace')='array' then h->'trace' else '[]'::jsonb end) t
            where coalesce(t->>'location_count','0') ~ '^[1-9][0-9]* and a.completed_at<'2027-01-02 12:10+00'::timestamptz and a.failure_detail='relevance_confirmed_identity_unverified')
      or (a.attempt_count<2 and (
        (a.outcome='started' and a.started_at<now()-interval '20 minutes')
        or (a.outcome in ('intake_unconfirmed','error') and a.completed_at<now()-interval '1 hour')
        or (a.outcome='permission_unconfirmed' and a.completed_at<'2027-01-02 12:00+00'::timestamptz
          and (a.failure_detail like 'relevance_confirmed%' or d.domain ~* '(funeral|cremat|hospice|grief|bereav|memorial|genealog|senior|cemeter|mortuar|historical|familyhistory|retirement)'))
        or (a.outcome='unavailable' and a.completed_at<now()-interval '24 hours'
          and coalesce(a.failure_detail,'') ~ '(^|:)(robots_timeout|robots_http_500|robots_http_502|robots_http_503|robots_http_504|dns_timeout|page_timeout|page_http_500|page_http_502|page_http_503|page_http_504)$')
      )))
    order by relevance_hint desc,(d.everloved_backlinks>0 and d.forevermissed_backlinks>0) desc,
      (d.everloved_backlinks::bigint+d.forevermissed_backlinks::bigint) desc,d.domain
    limit capacity for update of d skip locked
  loop
    if attempt.attempt_count is null then
      insert into public.outreach_bing_contact_attempts(domain) values(attempt.domain) on conflict do nothing;
    else
      update public.outreach_bing_contact_attempts a
      set attempt_history=a.attempt_history||jsonb_build_array(jsonb_build_object('started_at',a.started_at,'completed_at',a.completed_at,'outcome',a.outcome,'failure_detail',a.failure_detail)),
        attempt_count=a.attempt_count+1,started_at=now(),completed_at=null,outcome='started',failure_detail=null,facebook_url=null,intake_id=null
      where a.domain=attempt.domain and a.attempt_count=attempt.attempt_count and a.attempt_count<5;
    end if;
    if found then picked:=picked||jsonb_build_array(to_jsonb(attempt)-'attempt_count'-'relevance_hint'); end if;
  end loop;
  return jsonb_build_object('status',case when jsonb_array_length(picked)=0 then 'source_exhausted' else 'claimed' end,
    'reserve',reserve,'target',settings.research_target_reserve,'queued',queued,'rows',picked);
end
$function$
)))
      or (a.attempt_count<4 and a.outcome='identity_unconfirmed' and a.completed_at<'2027-01-02 12:10+00'::timestamptz and a.failure_detail='relevance_confirmed_identity_unverified')
      or (a.attempt_count<2 and (
        (a.outcome='started' and a.started_at<now()-interval '20 minutes')
        or (a.outcome in ('intake_unconfirmed','error') and a.completed_at<now()-interval '1 hour')
        or (a.outcome='permission_unconfirmed' and a.completed_at<'2027-01-02 12:00+00'::timestamptz
          and (a.failure_detail like 'relevance_confirmed%' or d.domain ~* '(funeral|cremat|hospice|grief|bereav|memorial|genealog|senior|cemeter|mortuar|historical|familyhistory|retirement)'))
        or (a.outcome='unavailable' and a.completed_at<now()-interval '24 hours'
          and coalesce(a.failure_detail,'') ~ '(^|:)(robots_timeout|robots_http_500|robots_http_502|robots_http_503|robots_http_504|dns_timeout|page_timeout|page_http_500|page_http_502|page_http_503|page_http_504)$')
      )))
    order by relevance_hint desc,(d.everloved_backlinks>0 and d.forevermissed_backlinks>0) desc,
      (d.everloved_backlinks::bigint+d.forevermissed_backlinks::bigint) desc,d.domain
    limit capacity for update of d skip locked
  loop
    if attempt.attempt_count is null then
      insert into public.outreach_bing_contact_attempts(domain) values(attempt.domain) on conflict do nothing;
    else
      update public.outreach_bing_contact_attempts a
      set attempt_history=a.attempt_history||jsonb_build_array(jsonb_build_object('started_at',a.started_at,'completed_at',a.completed_at,'outcome',a.outcome,'failure_detail',a.failure_detail)),
        attempt_count=a.attempt_count+1,started_at=now(),completed_at=null,outcome='started',failure_detail=null,facebook_url=null,intake_id=null
      where a.domain=attempt.domain and a.attempt_count=attempt.attempt_count and a.attempt_count<4;
    end if;
    if found then picked:=picked||jsonb_build_array(to_jsonb(attempt)-'attempt_count'-'relevance_hint'); end if;
  end loop;
  return jsonb_build_object('status',case when jsonb_array_length(picked)=0 then 'source_exhausted' else 'claimed' end,
    'reserve',reserve,'target',settings.research_target_reserve,'queued',queued,'rows',picked);
end
$function$;
