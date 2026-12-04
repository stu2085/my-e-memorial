create table public.premium_video_pack_checkouts (
  memorial_id bigint primary key references public.memorials(id) on delete cascade,
  attempt_id uuid not null default gen_random_uuid(),
  expires_at bigint not null,
  stripe_session_id text unique,
  fulfilled_at timestamptz
);

alter table public.premium_video_pack_checkouts enable row level security;
revoke all on public.premium_video_pack_checkouts from anon, authenticated;
grant select, insert, update on public.premium_video_pack_checkouts to service_role;

create function public.fulfill_premium_video_pack(
  p_memorial_id bigint, p_attempt_id uuid, p_stripe_session_id text
) returns void
language plpgsql
set search_path = ''
as $$
declare
  checkout public.premium_video_pack_checkouts%rowtype;
begin
  select * into checkout from public.premium_video_pack_checkouts
    where memorial_id = p_memorial_id for update;
  if not found or checkout.attempt_id <> p_attempt_id
    or (checkout.stripe_session_id is not null
        and checkout.stripe_session_id <> p_stripe_session_id) then
    raise exception 'Premium video pack checkout was not found';
  end if;
  if checkout.fulfilled_at is not null then
    return;
  end if;

  update public.memorials
    set extra_video_minutes = coalesce(extra_video_minutes, 0) + 30
    where id = p_memorial_id and plan = 'premium' and payment_status = 'paid';
  if not found then
    raise exception 'Memorial is not eligible for the Premium video pack';
  end if;

  update public.premium_video_pack_checkouts
    set stripe_session_id = p_stripe_session_id, fulfilled_at = now()
    where memorial_id = p_memorial_id;
end;
$$;

revoke all on function public.fulfill_premium_video_pack(bigint, uuid, text)
  from public, anon, authenticated;
grant execute on function public.fulfill_premium_video_pack(bigint, uuid, text)
  to service_role;
