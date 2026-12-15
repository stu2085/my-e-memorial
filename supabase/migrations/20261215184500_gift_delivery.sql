-- Existing purchases must never enter the delivery queue.
alter table public.memorial_gifts
  add column delivery_mode text check (delivery_mode in ('immediate','scheduled','print')),
  add column delivery_at timestamptz,
  add column certificate jsonb,
  add column redemption_code text unique,
  add column purchaser_email_sent_at timestamptz,
  add column delivery_retry_at timestamptz,
  add column delivery_attempts integer not null default 0,
  add constraint gift_schedule_matches_mode check ((delivery_at is not null) = (delivery_mode is not distinct from 'scheduled')),
  add constraint gift_code_matches_mode check ((redemption_code is not null) = (delivery_mode is not distinct from 'print'));

create index memorial_gifts_due on public.memorial_gifts(delivery_retry_at)
  where delivery_retry_at is not null and status = 'purchased';
