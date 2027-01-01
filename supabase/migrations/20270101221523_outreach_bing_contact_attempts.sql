create table public.outreach_bing_contact_attempts (
 domain text primary key references public.outreach_competitor_domains(domain) on delete restrict,
 started_at timestamptz not null default now(),
 completed_at timestamptz,
 outcome text not null default 'started' check (outcome in ('started','invalid_source','unavailable','policy_hold','permission_unconfirmed','contact_unavailable','identity_unconfirmed','ambiguous_contact','no_published_contact','verified','intake_unconfirmed','duplicate_or_blocked','error')),
 facebook_url text,
 intake_id uuid references public.outreach_verified_intake(id),
 constraint bing_contact_completed check ((outcome='started' and completed_at is null) or (outcome<>'started' and completed_at is not null))
);
alter table public.outreach_bing_contact_attempts enable row level security;
revoke all on public.outreach_bing_contact_attempts from public,anon,authenticated;
grant select,insert,update on public.outreach_bing_contact_attempts to service_role;
comment on table public.outreach_bing_contact_attempts is 'Bing-only source contact discovery outcomes, no email addresses retained here; checked once per source. Only service role.';
