-- Recover already-persisted qualification evidence. No new discovery, auto-approval,
-- SMTP, recipient eligibility, permission hold, or suppression policy changes.
-- Retry only known transaction/lock conflicts; never retry business rejections,
-- unknown errors, expired evidence, or an operator cancellation.
create or replace function outreach_research.qualification_retry_allowed(
  p_state text, p_result text, p_attempts integer, p_evidence_received_at timestamptz,
  p_has_evidence boolean, p_at timestamptz
) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_state='error'
    and p_result in ('error_40001','error_40P01','error_55P03')
    and p_attempts between 1 and 3 and p_has_evidence
    and p_evidence_received_at between p_at-interval '7 days' and p_at, false);
$$;
revoke all on function outreach_research.qualification_retry_allowed(text,text,integer,timestamptz,boolean,timestamptz) from public, anon, authenticated, service_role;

create or replace function outreach_research.drain_qualification_jobs(p_limit integer default 25)
returns table(candidate_id uuid, result text)
language plpgsql set search_path = '' as $$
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
    if result in ('reserve_full','paused') then exit; end if;
  end loop;
end;
$$;
revoke all on function outreach_research.drain_qualification_jobs(integer) from public, anon, authenticated, service_role;

-- Preserve the existing one-minute cadence and reserve condition. Only extend
-- its work selector to include due, safely retryable saved-evidence failures.
select cron.alter_job(job_id:=j.jobid,command:=$cmd$DO $recovery$
BEGIN
 IF EXISTS (SELECT 1 FROM outreach_research.qualification_jobs q WHERE q.state IN ('ready','waiting_capacity') OR (
       outreach_research.qualification_retry_allowed(q.state,q.result,q.attempts,q.evidence_received_at,q.evidence IS NOT NULL,now())
       AND q.updated_at<=now()-interval '5 minutes'*q.attempts))
    AND EXISTS (SELECT 1 FROM public.outreach_settings WHERE id=1 AND outreach_research.reserve_count()<research_target_reserve)
 THEN
   PERFORM * FROM outreach_research.drain_qualification_jobs(25);
 END IF;
END
$recovery$;$cmd$)
from cron.job j where j.jobname='outreach-qualification-recovery';

create or replace function public.outreach_program_health()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s public.outreach_settings%rowtype;
  local_time timestamp := now() at time zone 'America/New_York';
  jobs jsonb;
  recovery jsonb;
  reserve integer;
  domains jsonb;
  messages jsonb;
begin
  select * into strict s from public.outreach_settings where id=1;
  if to_regprocedure('outreach_research.reserve_count()') is not null then
    execute 'select outreach_research.reserve_count()' into reserve;
  end if;
  if to_regclass('outreach_research.qualification_jobs') is not null then
    execute $q$select jsonb_build_object(
      'ready',count(*) filter(where state='ready'),
      'waiting_capacity',count(*) filter(where state='waiting_capacity'),
      'needs_evidence',count(*) filter(where state='needs_evidence'),
      'held',count(*) filter(where state='held'),
      'errors',count(*) filter(where state='error'),
      'retryable_errors',count(*) filter(where outreach_research.qualification_retry_allowed(state,result,attempts,evidence_received_at,evidence is not null,now())),
      'last_error',(select jsonb_build_object('candidate',c.organization_name,'result',q.result,'attempts',q.attempts,'at',q.updated_at)
        from outreach_research.qualification_jobs q join public.outreach_research_candidates c on c.id=q.candidate_id
        where q.state='error' order by q.updated_at desc,q.candidate_id limit 1),
      'last_approved',(select max(automatic_approval_at) from public.outreach_organizations),
      'last_job_update',max(updated_at))
      from outreach_research.qualification_jobs$q$ into jobs;
  end if;
  if to_regclass('cron.job') is not null and to_regclass('cron.job_run_details') is not null then
    execute $q$select jsonb_build_object('active',j.active,
      'last_run', (select jsonb_build_object('status',r.status,'started_at',r.start_time,'completed_at',r.end_time)
        from cron.job_run_details r where r.jobid=j.jobid order by r.start_time desc limit 1),
      'last_success_at',(select max(r.end_time) from cron.job_run_details r where r.jobid=j.jobid and r.status='succeeded'))
      from cron.job j where j.jobname='outreach-qualification-recovery' limit 1$q$ into recovery;
  end if;
  if to_regclass('public.outreach_competitor_domains') is not null then
    execute $q$select jsonb_build_object(
      'pending',count(*) filter(where status='pending'),
      'held',count(*) filter(where status in ('needs_review','deferred')),
      'last_review',max(checked_at),
      'last_domain',(select jsonb_build_object('domain',d.domain,'status',d.status,'at',d.checked_at)
        from public.outreach_competitor_domains d where d.checked_at is not null order by d.checked_at desc,d.domain limit 1))
      from public.outreach_competitor_domains$q$ into domains;
  end if;
  select jsonb_build_object(
    'used',count(*) filter(where email_type='initial' and status<>'cancelled'),
    'accepted',count(*) filter(where email_type='initial' and status='accepted' and sent_at is not null),
    'delivered',count(*) filter(where email_type='initial' and status='accepted' and delivery_state='delivered'),
    'followups_accepted',count(*) filter(where email_type='followup' and status='accepted' and sent_at is not null),
    'queued',count(*) filter(where status='accepted' and delivery_state='queued'),
    'bounced',count(*) filter(where delivery_state='bounced'),
    'failed',count(*) filter(where status='failed' or delivery_state='failed'))
    into messages from public.outreach_correspondence
    where direction='outgoing' and (coalesce(sent_at,created_at) at time zone 'America/New_York')::date=local_time::date;
  return jsonb_build_object(
    'as_of',now(), 'enabled',s.enabled,'auto_approve',s.auto_approve,
    'direct_research_enabled',s.research_enabled,'reserve',reserve,'reserve_target',s.research_target_reserve,
    'daily_limit',least(10,s.daily_new_limit),
    'send_window',extract(isodow from local_time)<=5 and extract(hour from local_time) between 9 and 16,
    'send_window_minutes',greatest(0,extract(hour from local_time)::integer*60+extract(minute from local_time)::integer-540),
    'schedule_valid',s.weekdays_only and s.timezone='America/New_York',
    'sender_details_valid',coalesce(nullif(trim(s.business_mailing_address),'') is not null
      and nullif(trim(s.sender_name),'') is not null and nullif(trim(s.business_name),'') is not null
      and s.unsubscribe_footer ilike '%unsubscribe%',false),
    'followup_settings_valid',s.followup_days=7 and s.max_followups=1,
    'reply_checked_at',s.reply_checked_at,'reply_check_failed_at',s.reply_check_failed_at,
    'unresolved_count',(select count(*) from public.outreach_correspondence where direction='outgoing' and status in ('sending','uncertain')),
    'unresolved_since',(select min(created_at) from public.outreach_correspondence where direction='outgoing' and status in ('sending','uncertain')),
    'last_sent',(select max(sent_at) from public.outreach_correspondence where direction='outgoing' and status='accepted'),
    'last_assessment',(select max(last_researched_at) from public.outreach_research_candidates),
    'candidates_waiting',(select count(*) from public.outreach_research_candidates where status in ('pending','needs_review')),
    'jobs',jobs,'recovery',recovery,'domains',domains,'messages',messages,
    'sender',(select to_jsonb(h) from public.outreach_worker_health h where component='sender'),
    'backlinks',(select to_jsonb(h) from public.outreach_worker_health h where component='backlinks'),
    'backlinks_due',(select count(*) from public.outreach_backlinks where check_permission is not null
      and permission_until>now()+interval '1 minute' and (last_checked_at is null or last_checked_at<now()-interval '1 day')),
    'last_backlink_check',(select max(last_checked_at) from public.outreach_backlinks)
  );
end;
$$;
revoke all on function public.outreach_program_health() from public, anon, authenticated;
grant execute on function public.outreach_program_health() to service_role;

-- Atomic migration smoke test. Synthetic invalid evidence cannot create letters.
-- A nested savepoint is deliberately rolled back after assertions; no fixture persists.
do $test$
declare
  ids uuid[]:=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
  k uuid;
  before_reserve integer;
  outcomes integer;
begin
  before_reserve:=outreach_research.reserve_count();
  if not outreach_research.qualification_retry_allowed('error','error_40001',1,now()-interval '1 hour',true,now())
    or not outreach_research.qualification_retry_allowed('error','error_40P01',3,now(),true,now())
    or outreach_research.qualification_retry_allowed('error','error_40001',4,now(),true,now())
    or outreach_research.qualification_retry_allowed('error','error_23505',1,now(),true,now())
    or outreach_research.qualification_retry_allowed('error','error_57014',1,now(),true,now())
    or outreach_research.qualification_retry_allowed('held','error_40001',1,now(),true,now())
    or outreach_research.qualification_retry_allowed('error','error_55P03',1,now()-interval '8 days',true,now())
    or outreach_research.qualification_retry_allowed('error','error_55P03',1,now(),false,now()) then
    raise exception 'Retry policy test failed';
  end if;
  if exists(select 1 from outreach_research.qualification_jobs where state in ('ready','waiting_capacity','error')) then return; end if;
  begin
  foreach k in array ids loop
    insert into public.outreach_research_candidates(id,source_key,source_record_id,organization_name,organization_type,website_url,status,country)
    values(k,'weekly_national','__qualification_recovery_fixture__'||k::text,'Synthetic recovery test '||k::text,'funeral_home','https://fixture.invalid/','needs_review','US');
  end loop;
  update outreach_research.qualification_jobs set state='error',result='error_40001',attempts=1,evidence='{}',evidence_received_at=now()-interval '1 hour',updated_at=now()-interval '10 minutes' where candidate_id=ids[1];
  update outreach_research.qualification_jobs set state='ready',result='queued',attempts=0,evidence='{}',evidence_received_at=now(),updated_at=now()-interval '5 minutes' where candidate_id=ids[2];
  update outreach_research.qualification_jobs set state='error',result='error_23505',attempts=1,evidence='{}',evidence_received_at=now(),updated_at=now()-interval '10 minutes' where candidate_id=ids[3];
  update outreach_research.qualification_jobs set state='error',result='error_55P03',attempts=1,evidence='{}',evidence_received_at=now(),updated_at=now()-interval '1 minute' where candidate_id=ids[4];
  update outreach_research.qualification_jobs set state='held',result='hold_permission',evidence=null where candidate_id=ids[5];
  update outreach_research.qualification_jobs set state='error',result='error_40001',attempts=4,evidence='{}',evidence_received_at=now(),updated_at=now()-interval '1 hour' where candidate_id=ids[6];
  select count(*) into outcomes from outreach_research.drain_qualification_jobs(25);
  if outcomes<>2 then raise exception 'Expected two outcomes, got %',outcomes; end if;
  if not exists(select 1 from outreach_research.qualification_jobs where candidate_id=ids[1] and state='held' and result='hold_evidence' and attempts=2)
    or not exists(select 1 from outreach_research.qualification_jobs where candidate_id=ids[2] and state='held' and result='hold_evidence' and attempts=1)
    or not exists(select 1 from outreach_research.qualification_jobs where candidate_id=ids[3] and state='error' and attempts=1)
    or not exists(select 1 from outreach_research.qualification_jobs where candidate_id=ids[4] and state='error' and attempts=1)
    or not exists(select 1 from outreach_research.qualification_jobs where candidate_id=ids[5] and state='held' and result='hold_permission')
    or not exists(select 1 from outreach_research.qualification_jobs where candidate_id=ids[6] and state='error' and attempts=4)
    or outreach_research.reserve_count()<>before_reserve then
    raise exception 'Recovery fixture safety assertion failed';
  end if;
  if (public.outreach_program_health()->'jobs'->>'errors')::integer<>3
    or (public.outreach_program_health()->'jobs'->>'retryable_errors')::integer<>1
    or public.outreach_program_health()->'domains'->'last_domain' is null then
    raise exception 'Health diagnostic assertion failed';
  end if;
  raise exception using errcode='PZ001',message='Rollback qualification recovery fixtures';
  exception when sqlstate 'PZ001' then null;
  end;
  if exists(select 1 from public.outreach_research_candidates where id=any(ids)) then
    raise exception 'Fixture rollback assertion failed';
  end if;
end;
$test$;
