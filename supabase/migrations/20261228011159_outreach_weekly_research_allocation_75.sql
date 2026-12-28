-- Owner-approved Dec 27 2026: scale national research intake to 75 per week.
-- The distribution, existing candidates, email sender, daily import cap,
-- approved reserve, template selection and qualification checks are unchanged.
-- One atomic migration: guard old function definitions and validate all plans
-- before the transaction can commit.
DO $migration$
DECLARE
  geo jsonb;
  before_settings jsonb;
  after_settings jsonb;
  effective date := date '2026-12-21';
  base_start date;
  d date;
  plan_before jsonb := '{}'::jsonb;
  expected jsonb;
  actual jsonb;
  week_sum integer;
  original_acl text[];
  new_acl text[];
BEGIN
  SELECT research_geography, to_jsonb(s)-'research_geography'-'updated_at'
    INTO STRICT geo,before_settings FROM public.outreach_settings s WHERE id=1 FOR UPDATE;
  IF geo ? 'weekly_multiplier' OR geo ? 'weekly_multiplier_start' THEN
    RAISE EXCEPTION 'Research multiplier already configured; review before applying';
  END IF;
  base_start := (geo->>'start')::date;
  IF base_start IS NULL OR base_start > effective
    OR (SELECT sum(x.value::integer) FROM jsonb_each_text(geo->'totals') x) IS DISTINCT FROM 100
    OR jsonb_array_length(geo->'weeks') IS DISTINCT FROM 4
    OR EXISTS (SELECT 1 FROM jsonb_array_elements(geo->'weeks') w WHERE
      (SELECT sum(x.value::integer) FROM jsonb_each_text(w.value) x) IS DISTINCT FROM 25) THEN
    RAISE EXCEPTION 'Original geographic weight plan differs from the verified 25-slot plan';
  END IF;
  IF pg_get_functiondef('outreach_research.week_plan(date)'::regprocedure) IS DISTINCT FROM $old_week$CREATE OR REPLACE FUNCTION outreach_research.week_plan(monday date)
 RETURNS TABLE(region text, target integer, imported integer)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  geo jsonb;
  n int;
  pos int;
  width int;
  week jsonb;
begin
  select research_geography into strict geo from public.outreach_settings where id=1;
  n := (monday-(geo->>'start')::date)/7;
  if extract(isodow from monday)<>1 or monday < (geo->>'start')::date then
    raise exception 'Use a Monday on or after the plan start';
  end if;
  week := geo->'weeks'->(n%4);
  width:=jsonb_array_length(geo->'rotation');
  select (n/4)*(geo->'totals'->>'OTHER')::int+coalesce(sum((v->>'OTHER')::int),0)
    into pos from jsonb_array_elements(geo->'weeks') with ordinality g(v,i) where i<=n%4;
  return query
  with slots as (
    select x.key as st, x.value::integer as qty from jsonb_each_text(week) x
      where x.key<>'OTHER' and x.value::integer>0
    union all
    select geo->'rotation'->>((pos+j)%width),1 from generate_series(0,(week->>'OTHER')::int-1) g(j)
  ), counts as (
    select c.state,count(*)::int as cnt from public.outreach_research_candidates c
      where c.source_key='weekly_national' and c.source_release=monday::text group by c.state
  )
  select st,sum(qty)::int,coalesce(max(cnt),0)
  from slots left join counts on counts.state=st group by st
  order by (st='NY') desc,sum(qty) desc,st;
end $function$
$old_week$
    OR pg_get_functiondef('outreach_research.import_batch(date,jsonb)'::regprocedure) IS DISTINCT FROM $old_import$CREATE OR REPLACE FUNCTION outreach_research.import_batch(monday date, prospects jsonb)
 RETURNS TABLE(item_number integer, result text)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  today date:=(now() at time zone 'America/New_York')::date;
  p jsonb;
  st text;
  site text;
  domain text;
  title text;
  typ text;
  normalized text;
  max_total int; daily_max int; daily_used int; reserve_target int;
  added int;
  inserted_id uuid;
  remaining jsonb;
begin
  if monday is null or monday<date_trunc('week',today::timestamp)::date or monday>date_trunc('week',today::timestamp)::date+49 or extract(isodow from monday)<>1 or jsonb_typeof(prospects) is distinct from 'array'
    or jsonb_array_length(prospects)>25 then raise exception 'Invalid week or batch'; end if;
  select 25,research_daily_limit,research_target_reserve into strict max_total,daily_max,reserve_target from public.outreach_settings where id=1 for update;
 select count(*) into daily_used from public.outreach_research_candidates where source_key='weekly_national' and (discovered_at at time zone 'America/New_York')::date=today;
  select jsonb_object_agg(region,target-imported) into remaining from outreach_research.week_plan(monday);
  select count(*) into added from public.outreach_research_candidates
    where source_key='weekly_national' and source_release=monday::text;
  item_number:=0;
  for p in select value from jsonb_array_elements(prospects) loop
    item_number:=item_number+1;
    st:=upper(trim(p->>'state'));
    title:=trim(p->>'name');
    typ:=p->>'category';
    site:=trim(p->>'website');
    domain:=outreach_research.domain_of(site);
    normalized:=regexp_replace(lower(title),'[^a-z0-9]','','g');
    if jsonb_typeof(p)<>'object' or length(p::text)>6000 or coalesce(length(normalized),0)<3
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
    elsif outreach_research.reserve_count()>=reserve_target then result:='reserve_full';
 elsif daily_used>=daily_max then result:='daily_research_limit';
 elsif added>=max_total or coalesce((remaining->>st)::int,0)<1 then result:='outside_allocation';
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
        remaining:=jsonb_set(remaining,array[st],to_jsonb((remaining->>st)::int-1));
        result:='needs_review';
      end if;
    end if;
    return next;
  end loop;
end $function$
$old_import$ THEN
    RAISE EXCEPTION 'Outreach functions changed; do not overwrite';
  END IF;
  SELECT array_agg(coalesce(proacl::text,'')||':'||prosecdef::text ORDER BY oid)
    INTO original_acl FROM pg_proc WHERE oid IN ('outreach_research.week_plan(date)'::regprocedure,'outreach_research.import_batch(date,jsonb)'::regprocedure);
  FOR d IN SELECT g::date FROM generate_series(greatest(base_start,effective-28)::timestamp,(effective+49)::timestamp,interval '7 days') g LOOP
    SELECT jsonb_object_agg(region,jsonb_build_object('target', target*case when d>=effective then 3 else 1 end,'imported',imported)),sum(target)::int
      INTO expected,week_sum FROM outreach_research.week_plan(d);
    IF week_sum IS DISTINCT FROM 25 THEN RAISE EXCEPTION 'Unexpected original weekly allocation at %',d; END IF;
    plan_before := plan_before||jsonb_build_object(d::text,expected);
  END LOOP;
  EXECUTE $new_week$CREATE OR REPLACE FUNCTION outreach_research.week_plan(monday date)
 RETURNS TABLE(region text, target integer, imported integer)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  geo jsonb;
  n int;
  pos int;
  width int;
  week jsonb;
  multiplier int := 1;
begin
  select research_geography into strict geo from public.outreach_settings where id=1;
  n := (monday-(geo->>'start')::date)/7;
  if extract(isodow from monday)<>1 or monday < (geo->>'start')::date then
    raise exception 'Use a Monday on or after the plan start';
  end if;
  -- Preserve the original state weights, rotation, and historical plans.
  -- Scale the resulting quotas only from the approved effective week onward.
  if geo->>'weekly_multiplier' = '3'
    and monday >= (geo->>'weekly_multiplier_start')::date then
    multiplier := 3;
  end if;
  week := geo->'weeks'->(n%4);
  width:=jsonb_array_length(geo->'rotation');
  select (n/4)*(geo->'totals'->>'OTHER')::int+coalesce(sum((v->>'OTHER')::int),0)
    into pos from jsonb_array_elements(geo->'weeks') with ordinality g(v,i) where i<=n%4;
  return query
  with slots as (
    select x.key as st, x.value::integer as qty from jsonb_each_text(week) x
      where x.key<>'OTHER' and x.value::integer>0
    union all
    select geo->'rotation'->>((pos+j)%width),1 from generate_series(0,(week->>'OTHER')::int-1) g(j)
  ), counts as (
    select c.state,count(*)::int as cnt from public.outreach_research_candidates c
      where c.source_key='weekly_national' and c.source_release=monday::text group by c.state
  )
  select st,sum(qty)::int * multiplier,coalesce(max(cnt),0)
  from slots left join counts on counts.state=st group by st
  order by (st='NY') desc,sum(qty) desc,st;
end $function$
$new_week$;
  EXECUTE $new_import$CREATE OR REPLACE FUNCTION outreach_research.import_batch(monday date, prospects jsonb)
 RETURNS TABLE(item_number integer, result text)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  today date:=(now() at time zone 'America/New_York')::date;
  p jsonb;
  st text;
  site text;
  domain text;
  title text;
  typ text;
  normalized text;
  max_total int; daily_max int; daily_used int; reserve_target int;
  added int;
  inserted_id uuid;
  remaining jsonb;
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
    title:=trim(p->>'name');
    typ:=p->>'category';
    site:=trim(p->>'website');
    domain:=outreach_research.domain_of(site);
    normalized:=regexp_replace(lower(title),'[^a-z0-9]','','g');
    if jsonb_typeof(p)<>'object' or length(p::text)>6000 or coalesce(length(normalized),0)<3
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
    elsif outreach_research.reserve_count()>=reserve_target then result:='reserve_full';
 elsif daily_used>=daily_max then result:='daily_research_limit';
 elsif added>=max_total or coalesce((remaining->>st)::int,0)<1 then result:='outside_allocation';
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
        remaining:=jsonb_set(remaining,array[st],to_jsonb((remaining->>st)::int-1));
        result:='needs_review';
      end if;
    end if;
    return next;
  end loop;
end $function$
$new_import$;
  UPDATE public.outreach_settings
    SET research_geography=geo||jsonb_build_object('weekly_multiplier',3,'weekly_multiplier_start',effective),
      updated_at=now()
    WHERE id=1;
  FOR d IN SELECT g::date FROM generate_series(greatest(base_start,effective-28)::timestamp,(effective+49)::timestamp,interval '7 days') g LOOP
    SELECT jsonb_object_agg(region,jsonb_build_object('target',target,'imported',imported)),sum(target)::int
      INTO actual,week_sum FROM outreach_research.week_plan(d);
    IF actual IS DISTINCT FROM plan_before->(d::text)
      OR week_sum IS DISTINCT FROM (CASE WHEN d>=effective THEN 75 ELSE 25 END) THEN
      RAISE EXCEPTION 'Allocation verification failed for %',d;
    END IF;
  END LOOP;
  SELECT to_jsonb(s)-'research_geography'-'updated_at' INTO after_settings FROM public.outreach_settings s WHERE id=1;
  IF after_settings IS DISTINCT FROM before_settings THEN RAISE EXCEPTION 'Unrelated settings changed'; END IF;
  SELECT array_agg(coalesce(proacl::text,'')||':'||prosecdef::text ORDER BY oid)
    INTO new_acl FROM pg_proc WHERE oid IN ('outreach_research.week_plan(date)'::regprocedure,'outreach_research.import_batch(date,jsonb)'::regprocedure);
  IF new_acl IS DISTINCT FROM original_acl THEN RAISE EXCEPTION 'Routine privileges changed'; END IF;
  -- Exercise the new entry path with an empty batch; do not insert test prospects.
  IF (SELECT count(*) FROM outreach_research.import_batch(date_trunc('week',now() at time zone 'America/New_York')::date,'[]'::jsonb)) <> 0 THEN
    RAISE EXCEPTION 'Empty batch unexpectedly produced a result';
  END IF;
END
$migration$;
