create function outreach_research.reserve_count()
returns integer language sql stable security invoker set search_path='' as $reserve$
 select count(*)::integer from public.outreach_organizations o
 where o.status='needs_review' and o.review_state='approved' and o.contact_verified_at is not null
 and o.reviewed_at is not null and o.manual_followup_date is null and o.contact_source_url like 'https://%'
 and o.contact_email ~ '^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}$'
 and length(trim(o.draft_subject)) between 1 and 300 and length(trim(o.draft_body)) between 1 and 20000
 and o.draft_subject !~ '[[:cntrl:]]' and (o.draft_subject||o.draft_body) !~ '\[[^]]+\]'
 and not exists(select from public.outreach_suppressions b where b.organization_id=o.id or lower(trim(b.email_address))=lower(o.contact_email))
 and not exists(select from public.outreach_backlinks l where l.organization_id=o.id and (l.status='active' or l.first_verified_at is not null))
 and not exists(select from public.outreach_correspondence m where m.organization_id=o.id or lower(trim(case when m.direction='incoming' then m.from_email else m.to_email end))=lower(o.contact_email))
 and 1=(select count(*) from public.outreach_templates t where t.organization_type=o.organization_type and t.email_type='initial' and t.approved_at is not null);
$reserve$;
revoke all on function outreach_research.reserve_count() from public,anon,authenticated,service_role;

do $patch$
declare
 def text;
 prior text;
 sig text;
begin
 def:=pg_get_functiondef('outreach_research.import_batch(date,jsonb)'::regprocedure);
 prior:=def;
 def:=replace(def,'max_total int;', 'max_total int; daily_max int; daily_used int; reserve_target int;');
 if def=prior then raise exception 'Missing declaration anchor'; end if;
 prior:=def;
 def:=replace(def,'monday<today-6 or monday>today+1', $a$monday<date_trunc('week',today::timestamp)::date or monday>date_trunc('week',today::timestamp)::date+49 or extract(isodow from monday)<>1$a$);
 if def=prior then raise exception 'Missing date anchor'; end if;
 prior:=def;
 def:=replace(def,'select least(25,research_daily_limit) into strict max_total from public.outreach_settings where id=1 for update;', $a$select 25,research_daily_limit,research_target_reserve into strict max_total,daily_max,reserve_target from public.outreach_settings where id=1 for update;
 select count(*) into daily_used from public.outreach_research_candidates where source_key='weekly_national' and (discovered_at at time zone 'America/New_York')::date=today;$a$);
 if def=prior then raise exception 'Missing settings anchor'; end if;
 prior:=def;
 def:=replace(def,'elsif added>=max_total', $a$elsif outreach_research.reserve_count()>=reserve_target then result:='reserve_full';
 elsif daily_used>=daily_max then result:='daily_research_limit';
 elsif added>=max_total$a$);
 if def=prior then raise exception 'Missing allocation anchor'; end if;
 prior:=def;
 def:=replace(def,'added:=added+1;','added:=added+1; daily_used:=daily_used+1;');
 if def=prior then raise exception 'Missing daily increment anchor'; end if;
 execute def;

 foreach sig in array array['outreach_research.prepare_draft(uuid,text,text,text)','outreach_research.prepare_draft(uuid,text,text,text,text)'] loop
 def:=pg_get_functiondef(sig::regprocedure);
 prior:=def;
 def:=replace(def,$a$and source_release in (date_trunc('week',stamp at time zone 'America/New_York')::date::text,(date_trunc('week',stamp at time zone 'America/New_York')::date+7)::text) for update;$a$,$a$and source_release ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 and source_release <= (date_trunc('week',stamp at time zone 'America/New_York')::date+49)::text for update;$a$);
 if def=prior then raise exception 'Missing draft date anchor: %',sig; end if;
 prior:=def;
 def:=replace(def,$a$perform pg_advisory_xact_lock(hashtext('outreach_research.prepare_draft'));$a$,$a$perform pg_advisory_xact_lock(hashtext('outreach_research.prepare_draft'));
 if outreach_research.reserve_count()>=(select research_target_reserve from public.outreach_settings where id=1) then return 'reserve_full'; end if;$a$);
 if def=prior then raise exception 'Missing draft lock anchor: %',sig; end if;
 execute def;
 end loop;
end $patch$;

update public.outreach_settings set research_target_reserve=100 where id=1;
