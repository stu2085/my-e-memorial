create or replace function public.outreach_dashboard_counts()
returns jsonb
language sql stable security definer
set search_path to ''
as $function$
with approved_initial as (
  select o.id,c.sent_at
  from public.outreach_organizations o
  join public.outreach_correspondence c on c.organization_id=o.id
  where o.review_state='approved' and c.direction='outgoing'
    and c.email_type='initial' and c.status='accepted' and c.sent_at is not null
), bounds as (
  select date_trunc('day',now() at time zone 'America/New_York') as local_day
)
select jsonb_build_object(
  'approved_remaining',outreach_research.reserve_count(),
  'approved_sent',(select count(distinct id) from approved_initial),
  'approved_sent_today',(select count(distinct id) from approved_initial,bounds
    where sent_at >= (local_day at time zone 'America/New_York')
      and sent_at < ((local_day+interval '1 day') at time zone 'America/New_York'))
);
$function$;
revoke execute on function public.outreach_dashboard_counts() from public,anon,authenticated;
grant execute on function public.outreach_dashboard_counts() to service_role;
