-- Capacity applies to new general research acquisition, not the verified supplied backlog.
-- Preserve source, identity, consent/permission holds, suppression, duplicate,
-- template and auto-approval checks. No change to email sending or Exa flags.
-- Existing acquisition counters continue counting backlog intake conservatively.

-- Fail closed on schema drift rather than silently overriding later fixes.
DO $guard$
DECLARE
  expected record;
BEGIN
  FOR expected IN SELECT * FROM (VALUES
    ('outreach_research.drain_qualification_jobs(integer)','967c53a69cc8eb5d9a660c39f401f36c'),
    ('outreach_research.drain_verified_intake(integer)','a25099d80932f97c98d0894caff25640'),
    ('outreach_research.import_batch(date,jsonb)','df62707956356f4ebc62f39d1ccfb50d'),
    ('outreach_research.prepare_draft(uuid,text,text,text)','b181618d8f4c9b76b69cb1405017745c'),
    ('outreach_research.prepare_draft(uuid,text,text,text,text)','8d5b947ab59721b1b083605d0132332b'),
    ('outreach_research.prepare_legacy_draft(uuid,text,text,text,text,text,text,text)','22d17679f785a9d854466d2549c969ea'),
    ('outreach_research.prepare_legacy_professional_draft(uuid,text,text,text,text,text,text,text,text,text)','4c34917acaba83cf83e8e8ea972c41bf'),
    ('outreach_research.prepare_professional_draft(uuid,text,text,text,text,text,text)','87d12da2daebd4ef4b767c7af0ae361c'),
    ('outreach_research.process_qualification_job(uuid)','8fea57906f76d73a6a28b2585cdb9486')
  ) AS v(signature, checksum) LOOP
    IF md5(pg_get_functiondef(to_regprocedure(expected.signature))) IS DISTINCT FROM expected.checksum THEN
      RAISE EXCEPTION 'Outreach function changed since review: %', expected.signature;
    END IF;
  END LOOP;
END;
$guard$;

CREATE OR REPLACE FUNCTION outreach_research.import_batch(monday date, prospects jsonb)
 RETURNS TABLE(item_number integer, result text)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  today date:=(now() at time zone 'America/New_York')::date;
  p jsonb;
  st text;
  allocation_region text;
  site text;
  domain text;
  title text;
  typ text;
  normalized text;
  max_total int; daily_max int; daily_used int; reserve_target int;
  added int;
  inserted_id uuid;
  remaining jsonb;
  verified_backlog boolean;
begin
  if monday is null or monday<date_trunc('week',today::timestamp)::date or monday>date_trunc('week',today::timestamp)::date+49 or extract(isodow from monday)<>1 or jsonb_typeof(prospects) is distinct from 'array'
    or jsonb_array_length(prospects)>25 then raise exception 'Invalid week or batch'; end if;
  select research_daily_limit,research_target_reserve into strict daily_max,reserve_target from public.outreach_settings where id=1 for update;
  -- The per-week allocation now comes from the actual plan. Retain a hard
  -- upper ceiling of 75, and leave the daily and 25-item batch limits intact.
  select least(75,coalesce(sum(wp.target),0))::int into max_total
    from outreach_research.week_plan(monday) wp;
 select count(*) into daily_used from public.outreach_research_candidates where source_key='weekly_national' and (discovered_at at time zone 'America/New_York')::date=today;
  select jsonb_object_agg(region,target-imported) into remaining from outreach_research.week_plan(monday);
  select count(*) into added from public.outreach_research_candidates
    where source_key='weekly_national' and source_release=monday::text;
  item_number:=0;
  for p in select value from jsonb_array_elements(prospects) loop
    item_number:=item_number+1;
    st:=upper(trim(p->>'state'));
    allocation_region:=case when remaining ? 'US' then 'US' else st end;
    title:=trim(p->>'name');
    typ:=p->>'category';
    site:=trim(p->>'website');
    domain:=outreach_research.domain_of(site);
    normalized:=regexp_replace(lower(title),'[^a-z0-9]','','g');
    -- Exempt only a matching, current, trusted verified intake from the
    -- research acquisition ceilings. Ordinary imports remain bounded.
    select exists (
      select 1 from public.outreach_verified_intake qi
      join public.outreach_competitor_domains cd on cd.domain=qi.domain
      where qi.domain=outreach_research.domain_of(p->>'website')
        and qi.status='queued' and qi.prospect=p
        and qi.queued_at between now()-interval '7 days' and now()
        and qi.expected_status in ('pending','needs_review','deferred')
        and cd.status=qi.expected_status and cd.checked_at is not distinct from qi.expected_checked_at
        and (cd.everloved_backlinks>0 or cd.forevermissed_backlinks>0)
        and (cd.status<>'deferred' or cd.checked_at<now()-interval '7 days')
        and qi.evidence->'verified'='true'::jsonb and qi.evidence->'terms_checked'='true'::jsonb
        and qi.prospect->'checked'='true'::jsonb
        and qi.evidence->>'website'=p->>'website'
        and qi.evidence->>'identity_url'=p->>'source'
        and qi.evidence->>'relevance_url'=p->>'evidence'
        and outreach_research.domain_of(qi.evidence->>'contact_url')=qi.domain
        and coalesce(cd.research_note,'') !~* '(permission|robot|blocked|restriction|security challenge|no.solicit|terms|do not bypass|do not retry|captcha|cloudflare|mask(ed|s|ing)|obfuscat|protected form|no further access|access denied|automated access)'
        and not exists(select 1 from public.outreach_research_candidates c
          left join outreach_research.qualification_jobs j on c.id=j.candidate_id
          where outreach_research.domain_of(c.website_url)=qi.domain
            and (outreach_research.has_permission_hold(c.research_error,c.qualification_result) or j.state='held'))
    ) into verified_backlog;
    if jsonb_typeof(p)<>'object' or coalesce(st,'') not in ('AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY') or length(p::text)>6000 or coalesce(length(normalized),0)<3
      or length(title)>180 or title ~ '^[=+@-]|[[:cntrl:]]'
      or coalesce(length(trim(p->>'city')),0) not between 2 and 120
      or coalesce(typ,'') not in ('funeral_home','hospice','grief_support','senior_living','genealogy','memorial_resource')
      or coalesce(site,'') !~ '^https://[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}/?$'
      or domain in ('myememorial.com','facebook.com','instagram.com','linkedin.com')
      or coalesce(length(trim(p->>'fit')),0)<12 or coalesce(length(trim(p->>'basis')),0)<10
      or coalesce(p->>'source','') !~ '^https://[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}/'
      or coalesce(p->>'evidence','') !~ '^https://[a-zA-Z0-9.-]+[.][a-zA-Z]{2,}/'
      or outreach_research.domain_of(p->>'evidence') is distinct from domain
      or p::text like '%@%' or p->>'checked' is distinct from 'true'
      then result:='incomplete';
    elsif exists(
      select 1 from public.outreach_research_candidates c where outreach_research.domain_of(c.website_url)=domain
        or regexp_replace(lower(c.organization_name),'[^a-z0-9]','','g')=normalized
      union all select 1 from public.outreach_organizations o where
        regexp_replace(lower(btrim(o.website_domain)),'^www[.]','')=domain
        or regexp_replace(lower(o.organization_name),'[^a-z0-9]','','g')=normalized
      union all select 1 from public.outreach_suppressions s where split_part(lower(trim(s.email_address)),'@',2)=domain
      union all select 1 from public.outreach_correspondence m
        where split_part(lower(trim(case when m.direction='incoming' then m.from_email else m.to_email end)),'@',2)=domain
    ) then result:='existing_or_excluded';
    elsif not verified_backlog and outreach_research.reserve_count()>=reserve_target then result:='reserve_full';
 elsif not verified_backlog and daily_used>=daily_max then result:='daily_research_limit';
 elsif not verified_backlog and (added>=max_total or coalesce((remaining->>allocation_region)::int,0)<1) then result:='outside_allocation';
    else
      insert into public.outreach_research_candidates
        (source_key,source_record_id,organization_name,organization_type,city,state,country,website_url,status,
         source_category,source_release,source_provenance)
      values('weekly_national',domain,title,typ,trim(p->>'city'),st,'US',site,'needs_review',typ,monday::text,
        jsonb_build_array(jsonb_build_object('source',p->>'source','evidence',p->>'evidence',
        'basis',p->>'basis','fit',p->>'fit','checked_at',now(),'batch',monday)))
      on conflict(source_key,source_record_id) do nothing returning id into inserted_id;
      if inserted_id is null then result:='existing_or_excluded';
      else
        added:=added+1; daily_used:=daily_used+1;
        if not verified_backlog then
          remaining:=jsonb_set(remaining,array[allocation_region],to_jsonb((remaining->>allocation_region)::int-1));
        end if;
        result:='needs_review';
      end if;
    end if;
    return next;
  end loop;
end $function$;

CREATE OR REPLACE FUNCTION outreach_research.drain_verified_intake(p_limit integer DEFAULT 5)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  item public.outreach_verified_intake%rowtype;
  competitor public.outreach_competitor_domains%rowtype;
  result text; import_result text; new_candidate uuid; handled integer:=0; day_monday date;
begin
  if p_limit is null or p_limit<1 then return 0; end if;
  perform 1 from public.outreach_settings where id=1 for update;
  if not found then return 0; end if;
  day_monday:=date_trunc('week',now() at time zone 'America/New_York')::date;
  for item in select * from public.outreach_verified_intake q where q.status='queued' order by q.queued_at,q.id limit least(p_limit,10) for update skip locked loop
    result:=null; import_result:=null; new_candidate:=null;
    begin
      select * into competitor from public.outreach_competitor_domains d where d.domain=item.domain for update;
      if not found or competitor.status is distinct from item.expected_status or competitor.checked_at is distinct from item.expected_checked_at then result:='hold_stale_domain';
      elsif competitor.status not in ('pending','needs_review','deferred') or not (coalesce(competitor.everloved_backlinks,0)>0 or coalesce(competitor.forevermissed_backlinks,0)>0) then result:='hold_ineligible_domain';
      elsif item.queued_at<now()-interval '7 days' or item.queued_at>now() then result:='hold_stale_evidence';
      elsif competitor.status='deferred' and (competitor.checked_at is null or competitor.checked_at>=now()-interval '7 days') then result:='hold_deferred';
      elsif coalesce(competitor.research_note,'') ~* '(permission|robot|blocked|restriction|security challenge|no.solicit|terms|do not bypass|do not retry|captcha|cloudflare|mask(ed|s|ing)|obfuscat|protected form|no further access|access denied|automated access)'
        or exists(select 1 from public.outreach_research_candidates c left join outreach_research.qualification_jobs j on c.id=j.candidate_id where outreach_research.domain_of(c.website_url)=item.domain and (outreach_research.has_permission_hold(c.research_error,c.qualification_result) or j.state='held')) then result:='hold_permission_or_job';
      elsif item.evidence->'verified' is distinct from 'true'::jsonb or item.evidence->'terms_checked' is distinct from 'true'::jsonb or item.prospect->'checked' is distinct from 'true'::jsonb
        or outreach_research.domain_of(item.prospect->>'website') is distinct from item.domain
        or outreach_research.domain_of(item.evidence->>'website') is distinct from item.domain
        or item.prospect->>'source' is distinct from item.evidence->>'identity_url'
        or item.prospect->>'evidence' is distinct from item.evidence->>'relevance_url'
        or item.prospect->>'website' is distinct from item.evidence->>'website'
        or item.evidence->>'contact_url' is null
        or outreach_research.domain_of(item.evidence->>'contact_url') is distinct from item.domain
        then result:='hold_unverified_input';
      else
        select b.result into strict import_result from outreach_research.import_batch(day_monday,jsonb_build_array(item.prospect)) b;
        if import_result='needs_review' then
          select c.id into strict new_candidate from public.outreach_research_candidates c where c.source_key='weekly_national' and c.source_record_id=item.domain;
          result:=outreach_research.submit_qualification_evidence(new_candidate,item.evidence);
          if result in ('auto_approved','draft') then
            update public.outreach_competitor_domains d
            set status='qualified',checked_at=now(),evidence_url=item.evidence->>'relevance_url',
                research_note=concat_ws(E'\n',nullif(d.research_note,''),'Verified intake processed through existing qualification: '||result||'; candidate '||new_candidate::text||'.')
            where d.domain=item.domain and d.status=item.expected_status and d.checked_at is not distinct from item.expected_checked_at;
            if not found then raise exception 'Competitor row changed during intake'; end if;
          end if;
        else
          result:='import_'||coalesce(import_result,'unknown');
        end if;
      end if;
    exception when others then
      result:='error_'||sqlstate; new_candidate:=null;
    end;
    update public.outreach_verified_intake q set status=case when result in ('auto_approved','draft') then 'processed' when result like 'error_%' then 'error' else 'held' end,
      outcome=coalesce(result,'error_no_result'),candidate_id=new_candidate,completed_at=now(),prospect=null,evidence=null where q.id=item.id;
    handled:=handled+1;
  end loop;
  return handled;
end $function$;

CREATE OR REPLACE FUNCTION outreach_research.drain_qualification_jobs(p_limit integer DEFAULT 25)
 RETURNS TABLE(candidate_id uuid, result text)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  k uuid;
  j outreach_research.qualification_jobs%rowtype;
  err_state text;
begin
  -- One native drain at a time. Preserve settings -> candidate -> job lock order,
  -- and skip rows locked by live evidence submissions rather than blocking a batch.
  if not pg_try_advisory_xact_lock(hashtextextended('outreach_research.qualification_drain',0)) then return; end if;
  perform 1 from public.outreach_settings s where s.id=1 for share;
  if not found then return; end if;
  for k in
    select q.candidate_id from outreach_research.qualification_jobs q
    where q.state in ('ready','waiting_capacity') or (
      outreach_research.qualification_retry_allowed(q.state,q.result,q.attempts,q.evidence_received_at,q.evidence is not null,now())
      and q.updated_at<=now()-interval '5 minutes'*q.attempts
    )
    order by q.updated_at,q.candidate_id limit least(greatest(coalesce(p_limit,25),1),100)
  loop
    perform 1 from public.outreach_research_candidates c where c.id=k for update skip locked;
    if not found then continue; end if;
    select * into j from outreach_research.qualification_jobs q where q.candidate_id=k for update skip locked;
    if not found then continue; end if;
    if j.state='error' then
      if not outreach_research.qualification_retry_allowed(j.state,j.result,j.attempts,j.evidence_received_at,j.evidence is not null,now())
        or j.updated_at>now()-interval '5 minutes'*j.attempts then continue; end if;
      -- The existing process function checks candidate state, permission holds,
      -- evidence freshness, suppression, duplicate, capacity and approved templates.
      update outreach_research.qualification_jobs q set state='ready' where q.candidate_id=k;
    elsif j.state not in ('ready','waiting_capacity') then continue;
    end if;
    candidate_id:=k;
    begin
      result:=outreach_research.process_qualification_job(k);
    exception when others then
      -- The savepoint rolls back this job's partial changes; unrelated jobs continue.
      get stacked diagnostics err_state=returned_sqlstate;
      result:='error_'||err_state;
      update outreach_research.qualification_jobs q set state='error',result='error_'||err_state,
        attempts=q.attempts+1,updated_at=now() where q.candidate_id=k;
    end;
    return next;
    if result='paused' then exit; end if;
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION outreach_research.prepare_draft(candidate uuid, address text, source_url text, evidence text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 c public.outreach_research_candidates%rowtype;
 t public.outreach_templates%rowtype;
 automatic boolean; domain_name text; subj text; msg text; kind text; stamp timestamptz:=now();
begin
 select auto_approve into automatic from public.outreach_settings where id=1 for share;
 if not found then return 'paused'; end if;
 select * into c from public.outreach_research_candidates where id=candidate and source_key='weekly_national' and status='needs_review'
 and source_release ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 and source_release <= (date_trunc('week',stamp at time zone 'America/New_York')::date+49)::text for update;
 if not found then return 'not_pending'; end if;
 if outreach_research.has_permission_hold(c.research_error,c.qualification_result) then return 'hold_permission'; end if;
 domain_name:=regexp_replace(lower(split_part(c.website_url,'/',3)),'^www\.','');
 if domain_name is null or domain_name !~ '^[a-z0-9.-]+\.[a-z]{2,}$' or source_url is null or source_url !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
 or regexp_replace(lower(split_part(source_url,'/',3)),'^www\.','')<>domain_name
 or not outreach_research.business_mailbox_valid(address)
 or coalesce(length(trim(evidence)),0) not between 20 and 400 or evidence ~ '[[:cntrl:]@]' or c.organization_name ~ '[[:cntrl:]\[\]]'
 or nullif(trim(c.source_provenance->0->>'fit'),'') is null then return 'hold_evidence'; end if;
 perform pg_advisory_xact_lock(hashtext('outreach_research.prepare_draft'));
 if exists(select from public.outreach_organizations where lower(trim(contact_email))=address or lower(website_domain)=domain_name or lower(trim(organization_name))=lower(trim(c.organization_name)))
 or exists(select from public.outreach_suppressions where lower(trim(email_address))=address) then return 'hold_duplicate_or_blocked'; end if;
 foreach kind in array array['followup','initial'] loop
 select * into strict t from public.outreach_templates where organization_type=c.organization_type and email_type=kind and active and approved_at is not null;
 subj:=trim(replace(replace(replace(t.subject_template,'[Organization Name]',c.organization_name),'[Contact Name]','Team'),'**',''));
 msg:=trim(replace(replace(replace(t.body_template,'[Organization Name]',c.organization_name),'[Contact Name]','Team'),'**',''));
 if subj='' or msg='' or subj ~ '[[:cntrl:]]' or (subj||msg) ~ '[\[\]]' then return 'hold_template'; end if;
 end loop;
 insert into public.outreach_organizations(organization_name,organization_type,website_url,website_domain,state,city,contact_name,contact_email,contact_source_url,contact_verified_at,draft_subject,draft_body,status,relevance_reason,review_state,reviewed_at,automatic_approval_at)
 values(c.organization_name,c.organization_type,c.website_url,domain_name,c.state,c.city,'Team',address,source_url,stamp,subj,msg,'needs_review',c.source_provenance->0->>'fit',
 case when automatic then 'approved' else 'draft' end,case when automatic then stamp end,case when automatic then stamp end);
 update public.outreach_research_candidates set status='processed',updated_at=stamp,source_provenance=source_provenance||jsonb_build_array(jsonb_build_object('method','automated public role check','url',source_url,'basis',evidence,'checked_at',stamp)) where id=candidate;
 return case when automatic then 'auto_approved' else 'draft' end;
exception when no_data_found or too_many_rows then return 'hold_template'; when unique_violation then return 'hold_duplicate_or_blocked';
end $function$;

CREATE OR REPLACE FUNCTION outreach_research.prepare_draft(candidate uuid, address text, source_url text, evidence text, resource_title text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 c public.outreach_research_candidates%rowtype;
 t public.outreach_templates%rowtype;
 automatic boolean; domain_name text; subj text; msg text; kind text; stamp timestamptz:=now(); resource_url text;
begin
 select auto_approve into automatic from public.outreach_settings where id=1 for share;
 if not found then return 'paused'; end if;
 select * into c from public.outreach_research_candidates where id=candidate and source_key='weekly_national' and status='needs_review'
 and source_release ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 and source_release <= (date_trunc('week',stamp at time zone 'America/New_York')::date+49)::text for update;
 if not found then return 'not_pending'; end if;
 if outreach_research.has_permission_hold(c.research_error,c.qualification_result) then return 'hold_permission'; end if;
 if c.organization_type<>'memorial_resource' then
  return outreach_research.prepare_draft(candidate,address,source_url,evidence);
 end if;
 domain_name:=regexp_replace(lower(split_part(c.website_url,'/',3)),'^www\.','');
 resource_url:=c.source_provenance->0->>'evidence';
 if resource_title is null or length(trim(resource_title)) not between 3 and 180 or resource_title ~ '[[:cntrl:]<>@]' or strpos(resource_title,'[')>0 or strpos(resource_title,']')>0 or coalesce(resource_url,'') !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$' or regexp_replace(lower(split_part(resource_url,'/',3)),'^www\.','') is distinct from domain_name then return 'hold_resource_title'; end if;
 if domain_name is null or domain_name !~ '^[a-z0-9.-]+\.[a-z]{2,}$' or source_url is null or source_url !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
 or regexp_replace(lower(split_part(source_url,'/',3)),'^www\.','')<>domain_name
 or not outreach_research.business_mailbox_valid(address)
 or coalesce(length(trim(evidence)),0) not between 20 and 400 or evidence ~ '[[:cntrl:]@]' or c.organization_name ~ '[[:cntrl:]\[\]]'
 or nullif(trim(c.source_provenance->0->>'fit'),'') is null then return 'hold_evidence'; end if;
 perform pg_advisory_xact_lock(hashtext('outreach_research.prepare_draft'));
 if exists(select from public.outreach_organizations where lower(trim(contact_email))=address or lower(website_domain)=domain_name or lower(trim(organization_name))=lower(trim(c.organization_name)))
 or exists(select from public.outreach_suppressions where lower(trim(email_address))=address) then return 'hold_duplicate_or_blocked'; end if;
 foreach kind in array array['followup','initial'] loop
 select * into strict t from public.outreach_templates where organization_type=c.organization_type and email_type=kind and active and approved_at is not null;
 subj:=trim(replace(replace(replace(replace(t.subject_template,'[Organization Name]',c.organization_name),'[Contact Name]','Team'),'**',''),'[Verified Resource Page or Article Title]',trim(resource_title)));
 msg:=trim(replace(replace(replace(replace(t.body_template,'[Organization Name]',c.organization_name),'[Contact Name]','Team'),'**',''),'[Verified Resource Page or Article Title]',trim(resource_title)));
 if subj='' or msg='' or subj ~ '[[:cntrl:]]' or (subj||msg) ~ '[\[\]]' then return 'hold_template'; end if;
 end loop;
 insert into public.outreach_organizations(organization_name,organization_type,website_url,website_domain,state,city,contact_name,contact_email,contact_source_url,contact_verified_at,draft_subject,draft_body,status,relevance_reason,review_state,reviewed_at,automatic_approval_at,resource_page_url)
 values(c.organization_name,c.organization_type,c.website_url,domain_name,c.state,c.city,'Team',address,source_url,stamp,subj,msg,'needs_review',c.source_provenance->0->>'fit',
 case when automatic then 'approved' else 'draft' end,case when automatic then stamp end,case when automatic then stamp end,resource_url);
 update public.outreach_research_candidates set status='processed',updated_at=stamp,source_provenance=source_provenance||jsonb_build_array(jsonb_build_object('method','automated public role check','url',source_url,'basis',evidence,'checked_at',stamp,'resource_title',trim(resource_title),'resource_url',resource_url)) where id=candidate;
 return case when automatic then 'auto_approved' else 'draft' end;
exception when no_data_found or too_many_rows then return 'hold_template'; when unique_violation then return 'hold_duplicate_or_blocked';
end $function$;

CREATE OR REPLACE FUNCTION outreach_research.prepare_legacy_draft(candidate uuid, official_website text, identity_url text, relevance_url text, source_url text, address text, fit text, evidence text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 c public.outreach_research_candidates%rowtype;
 t public.outreach_templates%rowtype;
 automatic boolean; domain_name text; subj text; msg text; kind text;
 stamp timestamptz:=now(); conflict jsonb;
begin
 select auto_approve into automatic from public.outreach_settings where id=1 for share;
 if not found then return 'paused'; end if;
 select * into c from public.outreach_research_candidates where id=candidate
 and status='needs_review' and source_key in ('pa_overture_funeral_home_2026_11_18_0','ny_overture_pilot_2026_11_18_0','pa_senior_living') for update;
 if not found then return 'not_pending'; end if;
 if outreach_research.has_permission_hold(c.research_error,c.qualification_result) then return 'hold_permission'; end if;
 if c.country is distinct from 'US' or c.state is null or c.state not in ('PA','NY')
 or c.organization_type not in ('funeral_home','senior_living') or coalesce(trim(c.organization_name),'')=''
 or c.organization_name ~ '[[:cntrl:]]' or strpos(c.organization_name,'[')>0 or strpos(c.organization_name,']')>0 then return 'hold_identity'; end if;
 domain_name:=outreach_research.domain_of(official_website);
 if official_website is null or official_website !~ '^https://[A-Za-z0-9.-]+/$'
 or domain_name is null or domain_name !~ '^[a-z0-9.-]+[.][a-z]{2,}$'
 or identity_url is null or identity_url !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
 or outreach_research.domain_of(identity_url)=domain_name
 or relevance_url is null or relevance_url !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
 or outreach_research.domain_of(relevance_url) is distinct from domain_name
 or source_url is null or source_url !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
 or outreach_research.domain_of(source_url) is distinct from domain_name
 or not outreach_research.business_mailbox_valid(address)
 or coalesce(length(trim(fit)),0) not between 20 and 400 or fit ~ '[[:cntrl:]@]'
 or coalesce(length(trim(evidence)),0) not between 20 and 400 or evidence ~ '[[:cntrl:]@]'
 then return 'hold_evidence'; end if;
 -- Serialize with national qualification, retaining the auto-approval gate.
 perform pg_advisory_xact_lock(hashtext('outreach_research.prepare_draft'));
 conflict:=public.outreach_check_recipient_conflicts(domain_name,address);
 if coalesce((conflict->>'blocked')::boolean,true)
 or exists(select 1 from public.outreach_organizations o where lower(trim(o.organization_name))=lower(trim(c.organization_name)))
 or exists(select 1 from public.outreach_research_candidates other where other.id<>c.id and other.status<>'rejected' and (outreach_research.domain_of(other.website_url)=domain_name or lower(trim(other.organization_name))=lower(trim(c.organization_name))))
 or exists(select 1 from public.outreach_backlinks b where outreach_research.domain_of(b.source_url)=domain_name)
 or exists(select 1 from public.outreach_suppressions s where lower(split_part(trim(s.email_address),'@',2))=domain_name)
 or exists(select 1 from public.outreach_correspondence m where m.direction='outgoing' and lower(split_part(trim(m.to_email),'@',2))=domain_name)
 then return 'hold_duplicate_or_blocked'; end if;
 foreach kind in array array['followup','initial'] loop
 select * into strict t from public.outreach_templates where organization_type=c.organization_type and email_type=kind and active and approved_at is not null;
 subj:=trim(replace(replace(replace(t.subject_template,'[Organization Name]',c.organization_name),'[Contact Name]','Team'),'**',''));
 msg:=trim(replace(replace(replace(t.body_template,'[Organization Name]',c.organization_name),'[Contact Name]','Team'),'**',''));
 if coalesce(subj,'')='' or coalesce(msg,'')='' or subj ~ '[[:cntrl:]]' or strpos(subj||msg,'[')>0 or strpos(subj||msg,']')>0 then return 'hold_template'; end if;
 end loop;
 insert into public.outreach_organizations(organization_name,organization_type,website_url,website_domain,state,city,country,contact_name,contact_email,contact_source_url,contact_verified_at,draft_subject,draft_body,status,relevance_reason,review_state,reviewed_at,automatic_approval_at,discovery_source_url,website_verified_at,last_researched_at)
 values(c.organization_name,c.organization_type,official_website,domain_name,c.state,c.city,'US','Team',address,source_url,stamp,subj,msg,'needs_review',fit,
 case when automatic then 'approved' else 'draft' end,case when automatic then stamp end,case when automatic then stamp end,identity_url,stamp,stamp);
 -- Retain the original website and source provenance; append fresh qualification evidence.
 update public.outreach_research_candidates set status='processed',updated_at=stamp,last_researched_at=stamp,qualification_assessed_at=stamp,research_attempts=research_attempts+1,
 qualification_result=coalesce(qualification_result,'{}'::jsonb)||jsonb_build_object('reason','legacy_requalified','prior_reason',qualification_result->>'reason','official_website',official_website,'identity_url',identity_url,'relevance_url',relevance_url,'contact_url',source_url,'fit',fit,'basis',evidence,'reassessment_at',stamp)
 where id=candidate;
 return case when automatic then 'auto_approved' else 'draft' end;
exception when no_data_found or too_many_rows then return 'hold_template'; when unique_violation then return 'hold_duplicate_or_blocked';
end $function$;

CREATE OR REPLACE FUNCTION outreach_research.prepare_legacy_professional_draft(candidate uuid, official_website text, identity_url text, relevance_url text, source_url text, address text, fit text, evidence text, professional_name text, professional_title text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 c public.outreach_research_candidates%rowtype;
 t public.outreach_templates%rowtype;
 automatic boolean; domain_name text; subj text; msg text; kind text;
 stamp timestamptz:=now(); conflict jsonb;
begin
 select auto_approve into automatic from public.outreach_settings where id=1 for share;
 if not found then return 'paused'; end if;
 select * into c from public.outreach_research_candidates where id=candidate
 and status='needs_review' and source_key in ('pa_overture_funeral_home_2026_11_18_0','ny_overture_pilot_2026_11_18_0','pa_senior_living') for update;
 if not found then return 'not_pending'; end if;
 if outreach_research.has_permission_hold(c.research_error,c.qualification_result) then return 'hold_permission'; end if;
 if c.country is distinct from 'US' or c.state is null or c.state not in ('PA','NY')
 or c.organization_type not in ('funeral_home','senior_living') or coalesce(trim(c.organization_name),'')=''
 or c.organization_name ~ '[[:cntrl:]]' or strpos(c.organization_name,'[')>0 or strpos(c.organization_name,']')>0 then return 'hold_identity'; end if;
 domain_name:=outreach_research.domain_of(official_website);
 if official_website is null or official_website !~ '^https://[A-Za-z0-9.-]+/$'
 or domain_name is null or domain_name !~ '^[a-z0-9.-]+[.][a-z]{2,}$'
 or identity_url is null or identity_url !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
 or outreach_research.domain_of(identity_url)=domain_name
 or relevance_url is null or relevance_url !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
 or outreach_research.domain_of(relevance_url) is distinct from domain_name
 or source_url is null or source_url !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
 or outreach_research.domain_of(source_url) is distinct from domain_name
 or not outreach_research.professional_contact_valid(domain_name,address,professional_name,professional_title)
 or coalesce(length(trim(fit)),0) not between 20 and 400 or fit ~ '[[:cntrl:]@]'
 or coalesce(length(trim(evidence)),0) not between 20 and 400 or evidence ~ '[[:cntrl:]@]'
 then return 'hold_evidence'; end if;
 -- Serialize with national qualification, retaining the auto-approval gate.
 perform pg_advisory_xact_lock(hashtext('outreach_research.prepare_draft'));
 conflict:=public.outreach_check_recipient_conflicts(domain_name,address);
 if coalesce((conflict->>'blocked')::boolean,true)
 or exists(select 1 from public.outreach_organizations o where lower(trim(o.organization_name))=lower(trim(c.organization_name)))
 or exists(select 1 from public.outreach_research_candidates other where other.id<>c.id and other.status<>'rejected' and (outreach_research.domain_of(other.website_url)=domain_name or lower(trim(other.organization_name))=lower(trim(c.organization_name))))
 or exists(select 1 from public.outreach_backlinks b where outreach_research.domain_of(b.source_url)=domain_name)
 or exists(select 1 from public.outreach_suppressions s where lower(split_part(trim(s.email_address),'@',2))=domain_name)
 or exists(select 1 from public.outreach_correspondence m where m.direction='outgoing' and lower(split_part(trim(m.to_email),'@',2))=domain_name)
 then return 'hold_duplicate_or_blocked'; end if;
 foreach kind in array array['followup','initial'] loop
 select * into strict t from public.outreach_templates where organization_type=c.organization_type and email_type=kind and active and approved_at is not null;
 subj:=trim(replace(replace(replace(t.subject_template,'[Organization Name]',c.organization_name),'[Contact Name]',trim(professional_name)),'**',''));
 msg:=trim(replace(replace(replace(t.body_template,'[Organization Name]',c.organization_name),'[Contact Name]',trim(professional_name)),'**',''));
 if coalesce(subj,'')='' or coalesce(msg,'')='' or subj ~ '[[:cntrl:]]' or strpos(subj||msg,'[')>0 or strpos(subj||msg,']')>0 then return 'hold_template'; end if;
 end loop;
 insert into public.outreach_organizations(organization_name,organization_type,website_url,website_domain,state,city,country,contact_name,contact_title,contact_email,contact_source_url,contact_verified_at,draft_subject,draft_body,status,relevance_reason,review_state,reviewed_at,automatic_approval_at,discovery_source_url,website_verified_at,last_researched_at)
 values(c.organization_name,c.organization_type,official_website,domain_name,c.state,c.city,'US',trim(professional_name),trim(professional_title),address,source_url,stamp,subj,msg,'needs_review',fit,
 case when automatic then 'approved' else 'draft' end,case when automatic then stamp end,case when automatic then stamp end,identity_url,stamp,stamp);
 -- Retain the original website and source provenance; append fresh qualification evidence.
 update public.outreach_research_candidates set status='processed',updated_at=stamp,last_researched_at=stamp,qualification_assessed_at=stamp,research_attempts=research_attempts+1,
 qualification_result=coalesce(qualification_result,'{}'::jsonb)||jsonb_build_object('reason','legacy_professional_requalified','contact_name',trim(professional_name),'contact_title',trim(professional_title),'prior_reason',qualification_result->>'reason','official_website',official_website,'identity_url',identity_url,'relevance_url',relevance_url,'contact_url',source_url,'fit',fit,'basis',evidence,'reassessment_at',stamp)
 where id=candidate;
 return case when automatic then 'auto_approved' else 'draft' end;
exception when no_data_found or too_many_rows then return 'hold_template'; when unique_violation then return 'hold_duplicate_or_blocked';
end $function$;

CREATE OR REPLACE FUNCTION outreach_research.prepare_professional_draft(candidate uuid, address text, source_url text, evidence text, professional_name text, professional_title text, resource_title text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 c public.outreach_research_candidates%rowtype;
 t public.outreach_templates%rowtype;
 automatic boolean; domain_name text; subj text; msg text; kind text; stamp timestamptz:=now(); resource_url text;
begin
 select auto_approve into automatic from public.outreach_settings where id=1 for share;
 if not found then return 'paused'; end if;
 select * into c from public.outreach_research_candidates where id=candidate and source_key='weekly_national' and status='needs_review'
 and source_release ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 and source_release <= (date_trunc('week',stamp at time zone 'America/New_York')::date+49)::text for update;
 if not found then return 'not_pending'; end if;
 if c.country is distinct from 'US' then return 'hold_identity'; end if;
 if outreach_research.has_permission_hold(c.research_error,c.qualification_result) then return 'hold_permission'; end if;
 domain_name:=regexp_replace(lower(split_part(c.website_url,'/',3)),'^www\.','');
 if c.organization_type='memorial_resource' then
 resource_url:=c.source_provenance->0->>'evidence';
 if resource_title is null or length(trim(resource_title)) not between 3 and 180 or resource_title ~ '[[:cntrl:]<>@]' or strpos(resource_title,'[')>0 or strpos(resource_title,']')>0 or coalesce(resource_url,'') !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$' or regexp_replace(lower(split_part(resource_url,'/',3)),'^www\.','') is distinct from domain_name then return 'hold_resource_title'; end if;
 end if;
 if domain_name is null or domain_name !~ '^[a-z0-9.-]+\.[a-z]{2,}$' or source_url is null or source_url !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
 or regexp_replace(lower(split_part(source_url,'/',3)),'^www\.','')<>domain_name
 or not outreach_research.professional_contact_valid(domain_name,address,professional_name,professional_title)
 or coalesce(length(trim(evidence)),0) not between 20 and 400 or evidence ~ '[[:cntrl:]@]' or c.organization_name ~ '[[:cntrl:]\[\]]'
 or nullif(trim(c.source_provenance->0->>'fit'),'') is null then return 'hold_evidence'; end if;
 perform pg_advisory_xact_lock(hashtext('outreach_research.prepare_draft'));
 if exists(select from public.outreach_organizations where lower(trim(contact_email))=address or lower(website_domain)=domain_name or lower(trim(organization_name))=lower(trim(c.organization_name)))
 or exists(select from public.outreach_suppressions where lower(trim(email_address))=address or lower(split_part(trim(email_address),'@',2))=domain_name)
 or coalesce((public.outreach_check_recipient_conflicts(domain_name,address)->>'blocked')::boolean,true)
 or exists(select 1 from public.outreach_research_candidates other where other.id<>c.id and other.status<>'rejected' and (outreach_research.domain_of(other.website_url)=domain_name or lower(trim(other.organization_name))=lower(trim(c.organization_name))))
 or exists(select 1 from public.outreach_backlinks b where outreach_research.domain_of(b.source_url)=domain_name)
 or exists(select 1 from public.outreach_correspondence m where m.direction='outgoing' and lower(split_part(trim(m.to_email),'@',2))=domain_name)
 then return 'hold_duplicate_or_blocked'; end if;
 foreach kind in array array['followup','initial'] loop
 select * into strict t from public.outreach_templates where organization_type=c.organization_type and email_type=kind and active and approved_at is not null;
 subj:=trim(replace(replace(replace(replace(t.subject_template,'[Organization Name]',c.organization_name),'[Contact Name]',trim(professional_name)),'**',''),'[Verified Resource Page or Article Title]',coalesce(trim(resource_title),'')));
 msg:=trim(replace(replace(replace(replace(t.body_template,'[Organization Name]',c.organization_name),'[Contact Name]',trim(professional_name)),'**',''),'[Verified Resource Page or Article Title]',coalesce(trim(resource_title),'')));
 if subj='' or msg='' or subj ~ '[[:cntrl:]]' or (subj||msg) ~ '[\[\]]' then return 'hold_template'; end if;
 end loop;
 insert into public.outreach_organizations(organization_name,organization_type,website_url,website_domain,state,city,contact_name,contact_title,contact_email,contact_source_url,contact_verified_at,draft_subject,draft_body,status,relevance_reason,review_state,reviewed_at,automatic_approval_at,resource_page_url)
 values(c.organization_name,c.organization_type,c.website_url,domain_name,c.state,c.city,trim(professional_name),trim(professional_title),address,source_url,stamp,subj,msg,'needs_review',c.source_provenance->0->>'fit',
 case when automatic then 'approved' else 'draft' end,case when automatic then stamp end,case when automatic then stamp end,resource_url);
 update public.outreach_research_candidates set status='processed',updated_at=stamp,last_researched_at=stamp,qualification_assessed_at=stamp,source_provenance=source_provenance||jsonb_build_array(jsonb_build_object('method','automated public professional check','contact_name',trim(professional_name),'contact_title',trim(professional_title),'url',source_url,'basis',evidence,'checked_at',stamp,'resource_title',trim(resource_title),'resource_url',resource_url)) where id=candidate;
 return case when automatic then 'auto_approved' else 'draft' end;
exception when no_data_found or too_many_rows then return 'hold_template'; when unique_violation then return 'hold_duplicate_or_blocked';
end $function$;

CREATE OR REPLACE FUNCTION outreach_research.process_qualification_job(p_candidate uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 c public.outreach_research_candidates%rowtype;
 j outreach_research.qualification_jobs%rowtype;
 e jsonb; d text; a text; u text; i text; r text; site text; v text; f text; n text; t text; title text;
 outcome text;
begin
 -- Keep lock order consistent with the existing qualification routines.
 perform 1 from public.outreach_settings where id=1 for share;
 select * into c from public.outreach_research_candidates where id=p_candidate for update;
 if not found then return 'not_pending'; end if;
 select * into j from outreach_research.qualification_jobs where candidate_id=p_candidate for update;
 if not found then return 'not_queued'; end if;
 if c.status in ('processed','rejected') then
   update outreach_research.qualification_jobs set state='completed',result='already_'||c.status,evidence=null,updated_at=now() where candidate_id=p_candidate;
   return 'already_'||c.status;
 end if;
 if outreach_research.has_permission_hold(c.research_error,c.qualification_result) then
   update outreach_research.qualification_jobs set state='held',result='hold_permission',evidence=null,updated_at=now() where candidate_id=p_candidate;
   return 'hold_permission';
 end if;
 if j.state not in ('ready','waiting_capacity') then return j.result; end if;
 if j.evidence_received_at is null or j.evidence_received_at < now()-interval '7 days' then outcome:='hold_stale_evidence';
 elsif c.country is distinct from 'US' or c.status<>'needs_review' then outcome:='hold_identity';
 else
   perform pg_advisory_xact_lock(hashtext('outreach_research.prepare_draft'));
   e:=j.evidence; site:=e->>'website'; a:=e->>'email'; u:=e->>'contact_url'; i:=e->>'identity_url'; r:=e->>'relevance_url'; v:=e->>'basis'; f:=e->>'fit'; n:=e->>'professional_name'; t:=e->>'professional_title'; title:=e->>'resource_title'; d:=outreach_research.domain_of(site);
   if e->'verified' is distinct from 'true'::jsonb or e->'terms_checked' is distinct from 'true'::jsonb
     or site is null or site !~ '^https://[A-Za-z0-9.-]+/$'
     or d is null or d !~ '^[a-z0-9.-]+[.][a-z]{2,}$'
     or i is null or i !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
     or (outreach_research.domain_of(i) is not distinct from d and not (
       c.source_key='weekly_national' and c.organization_type<>'memorial_resource'
       and i=u and r=u
       and exists(select 1 from public.outreach_competitor_domains cd
         join public.outreach_verified_intake qi on qi.domain=cd.domain
         where cd.domain=d and (cd.everloved_backlinks>0 or cd.forevermissed_backlinks>0)
           and cd.status=qi.expected_status and cd.checked_at is not distinct from qi.expected_checked_at
           and qi.status='queued' and qi.evidence=e
           and qi.prospect->>'category'=c.organization_type
           and qi.prospect->>'state'=c.state)
     ))
     or r is null or r !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$' or outreach_research.domain_of(r) is distinct from d
     or u is null or u !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$' or outreach_research.domain_of(u) is distinct from d
     or coalesce(length(trim(v)),0) not between 20 and 400 or v ~ '[[:cntrl:]@]'
     or coalesce(length(trim(f)),0) not between 20 and 400 or f ~ '[[:cntrl:]@]'
     or a is null or a<>lower(trim(a))
     or (n is null)<>(t is null)
     or (n is null and not outreach_research.business_mailbox_valid(a))
     or (n is not null and not outreach_research.professional_contact_valid(d,a,n,t))
   then outcome:='hold_evidence';
   elsif c.source_key='weekly_national' and (outreach_research.domain_of(c.website_url) is distinct from d or c.source_provenance->0->>'source' is distinct from i or c.source_provenance->0->>'evidence' is distinct from r) then outcome:='hold_source_mismatch';
   elsif coalesce((public.outreach_check_recipient_conflicts(d,a)->>'blocked')::boolean,true)
     or exists(select 1 from public.outreach_organizations o where lower(trim(o.organization_name))=lower(trim(c.organization_name)))
     or exists(select 1 from public.outreach_research_candidates x where x.id<>c.id and x.status<>'rejected' and (outreach_research.domain_of(x.website_url)=d or lower(trim(x.organization_name))=lower(trim(c.organization_name))))
     or exists(select 1 from public.outreach_suppressions x where lower(split_part(trim(x.email_address),'@',2)) in (d,split_part(a,'@',2)))
     or exists(select 1 from public.outreach_backlinks x where outreach_research.domain_of(x.source_url)=d)
     or exists(select 1 from public.outreach_correspondence x where lower(split_part(trim(x.from_email),'@',2)) in (d,split_part(a,'@',2)) or lower(split_part(trim(x.to_email),'@',2)) in (d,split_part(a,'@',2)))
   then outcome:='hold_duplicate_or_blocked';
   elsif exists(select 1 from (values ('initial'),('followup')) k(kind) where 1<>(select count(*) from public.outreach_templates x where x.organization_type=c.organization_type and x.email_type=k.kind and x.active and x.approved_at is not null)) then outcome:='hold_template';
   else
     -- The existing private routines retain the auto-approval and validation gates.
     begin
       if c.source_key='weekly_national' then
         if n is not null then outcome:=outreach_research.prepare_professional_draft(c.id,a,u,v,n,t,title);
         elsif c.organization_type='memorial_resource' then outcome:=outreach_research.prepare_draft(c.id,a,u,v,title);
         else outcome:=outreach_research.prepare_draft(c.id,a,u,v); end if;
       elsif c.source_key in ('pa_overture_funeral_home_2026_11_18_0','ny_overture_pilot_2026_11_18_0','pa_senior_living') then
         if n is not null then outcome:=outreach_research.prepare_legacy_professional_draft(c.id,site,i,r,u,a,f,v,n,t);
         else outcome:=outreach_research.prepare_legacy_draft(c.id,site,i,r,u,a,f,v); end if;
       else outcome:='hold_unsupported_source'; end if;
     exception when others then outcome:='error_'||sqlstate; end;
   end if;
 end if;
 update outreach_research.qualification_jobs
 set state=case when outcome in ('auto_approved','draft') then 'completed' when outcome in ('reserve_full','paused') then 'waiting_capacity' when left(outcome,6)='error_' then 'error' else 'held' end,
 result=coalesce(outcome,'error_no_result'),attempts=attempts+1,
 evidence=case when outcome in ('reserve_full','paused') or left(outcome,6)='error_' then evidence else null end,
 updated_at=now() where candidate_id=p_candidate;
 return outcome;
end $function$;
