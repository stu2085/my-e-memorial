-- Read-only aggregate diagnostics + non-blocking cron completion telemetry.
-- No eligibility, sending, schedule, campaign or qualification changes.
create table if not exists public.outreach_worker_health (
  component text primary key check (component in ('sender','backlinks')),
  outcome text not null check (outcome in ('accepted','idle','cancelled','failed','uncertain','review_required','checked','no_due','check_failed')),
  started_at timestamptz not null,
  completed_at timestamptz not null,
  outcome_since timestamptz not null,
  last_success_at timestamptz
);
alter table public.outreach_worker_health enable row level security;
revoke all on public.outreach_worker_health from public, anon, authenticated;
grant select, insert, update on public.outreach_worker_health to service_role;

create or replace function public.outreach_record_worker_health(worker text, result text, started timestamptz)
returns void language sql set search_path = '' as $$
  insert into public.outreach_worker_health as h
    (component, outcome, started_at, completed_at, outcome_since, last_success_at)
  values (worker, result, started, now(), now(),
    case when result in ('accepted','idle','checked','no_due') then now() end)
  on conflict (component) do update set
    outcome = excluded.outcome, started_at = excluded.started_at,
    completed_at = excluded.completed_at,
    outcome_since = case when h.outcome = excluded.outcome then h.outcome_since else excluded.outcome_since end,
    last_success_at = coalesce(excluded.last_success_at, h.last_success_at)
  where excluded.started_at >= h.started_at;
$$;
revoke all on function public.outreach_record_worker_health(text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.outreach_record_worker_health(text,text,timestamptz) to service_role;

-- The private qualification subsystem and pg_cron are not installed in every
-- environment. Report unknown rather than pretending a missing worker is healthy.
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
      'last_review',max(checked_at))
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
