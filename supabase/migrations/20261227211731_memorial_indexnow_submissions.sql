-- Track IndexNow acceptance per removal event; preserve existing memorial data.
create table public.memorial_indexnow_submissions (
  memorial_id bigint not null references public.memorials(id) on delete cascade,
  removed_at timestamptz not null,
  last_attempted_at timestamptz not null,
  accepted_at timestamptz,
  response_status integer check (response_status between 100 and 599),
  primary key (memorial_id, removed_at),
  check (accepted_at is null or response_status in (200, 202))
);
alter table public.memorial_indexnow_submissions enable row level security;
revoke all on public.memorial_indexnow_submissions from public, anon, authenticated;
grant select, insert, update on public.memorial_indexnow_submissions to service_role;

create view public.pending_memorial_indexnow_removals
with (security_invoker = true) as
select m.id, m.slug, m.moderation_removed_at as removed_at, s.last_attempted_at
from public.memorials m
left join public.memorial_indexnow_submissions s
  on s.memorial_id = m.id and s.removed_at = m.moderation_removed_at
where m.moderation_removed_at is not null
  and m.slug is not null and m.slug <> ''
  and s.accepted_at is null;
revoke all on public.pending_memorial_indexnow_removals from public, anon, authenticated;
grant select on public.pending_memorial_indexnow_removals to service_role;
