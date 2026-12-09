create table public.ga4_checkout_deliveries (
  checkout_id text primary key,
  status text not null default 'claimed'
    check (status in (
      'claimed',
      'http_accepted',
      'failed',
      'uncertain'
    )),
  last_http_status integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ga4_checkout_deliveries
  enable row level security;

revoke all on public.ga4_checkout_deliveries
  from anon, authenticated;

grant select, insert, update
  on public.ga4_checkout_deliveries
  to service_role;
