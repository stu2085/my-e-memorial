-- Owner-facing messages only. Never expose internal admin notes or the admin ID.
create table public.owner_refund_declines (
  id uuid primary key,
  memorial_id bigint not null,
  owner_id uuid not null,
  actor uuid not null,
  reason text not null check (length(trim(reason)) between 12 and 700),
  created_at timestamptz not null default now()
);
create index owner_refund_declines_owner_idx on public.owner_refund_declines(owner_id,created_at desc);
create index owner_refund_declines_memorial_idx on public.owner_refund_declines(memorial_id,created_at desc);
alter table public.owner_refund_declines enable row level security;
revoke all on public.owner_refund_declines from public, anon, authenticated, service_role;
grant select,insert on public.owner_refund_declines to service_role;
grant select(memorial_id,reason,created_at) on public.owner_refund_declines to authenticated;
create policy "Owner can read their own refund messages" on public.owner_refund_declines
  for select to authenticated using (owner_id=(select auth.uid()));
