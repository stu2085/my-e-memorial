-- Deliberately independent of presentation deletion. No media or customer contact data.
create table public.presentation_refund_acknowledgments (
  presentation_id bigint primary key,
  memorial_id bigint not null,
  owner_id uuid not null,
  policy_version text not null,
  acknowledged_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp()
);
create index presentation_refund_memorial_idx on public.presentation_refund_acknowledgments(memorial_id,created_at);
alter table public.presentation_refund_acknowledgments enable row level security;
revoke all on public.presentation_refund_acknowledgments from public,anon,authenticated,service_role;
grant select, insert on public.presentation_refund_acknowledgments to service_role;

-- Only the authenticated owner route supplies this payload. The unique memorial_id
-- index arbitrates concurrent creations. Child failures roll back the entire call.
create function public.create_acknowledged_presentation(
  p_parent jsonb, p_items jsonb, p_music jsonb, p_version text, p_acknowledged_at timestamptz
) returns uuid language plpgsql set search_path='' as $$
declare
  p public.celebration_presentations%rowtype;
  new_id bigint;
  new_public_id uuid;
begin
  if p_version is distinct from '2026-12-16' or p_acknowledged_at is null then
    raise exception 'Refund acknowledgment required';
  end if;
  p := jsonb_populate_record(null::public.celebration_presentations,p_parent);
  perform 1 from public.memorials where id=p.memorial_id and owner_id=p.claimed_by
    and plan in ('basic','plus','premium') and payment_status in ('paid','free_beta')
    and is_living_preplan is not true and moderation_removed_at is null for update;
  if not found then raise exception 'Memorial is no longer eligible'; end if;

  insert into public.celebration_presentations(
    customer_email,person_name,birth_date,death_date,featured_photo_url,theme,status,
    payment_status,price_cents,amount_paid_cents,hosting_days,edit_token_hash,
    contributions_enabled,activated_at,expires_at,claimed_by,claimed_at,memorial_id,
    converted_memorial_id,converted_at,offline_backup_status)
  values (p.customer_email,p.person_name,p.birth_date,p.death_date,p.featured_photo_url,
    'classic','active','paid',0,0,60,p.edit_token_hash,false,now(),p.expires_at,
    p.claimed_by,now(),p.memorial_id,p.memorial_id,now(),'not_requested')
  returning id,public_id into new_id,new_public_id;

  insert into public.celebration_presentation_items(presentation_id,item_type,photo_url,
    storage_path,mux_asset_id,mux_playback_id,caption,attribution,submitted_by_name,
    source,approval_status,sort_order,duration_seconds)
  select new_id,item_type,photo_url,storage_path,mux_asset_id,mux_playback_id,caption,
    attribution,submitted_by_name,source,approval_status,sort_order,duration_seconds
  from jsonb_populate_recordset(null::public.celebration_presentation_items,p_items);

  insert into public.celebration_presentation_music(presentation_id,source_type,source_url,
    storage_path,title,artist,sort_order)
  select new_id,source_type,source_url,storage_path,title,artist,sort_order
  from jsonb_populate_recordset(null::public.celebration_presentation_music,p_music);

  insert into public.presentation_refund_acknowledgments
    (presentation_id,memorial_id,owner_id,policy_version,acknowledged_at)
  values (new_id,p.memorial_id,p.claimed_by,p_version,p_acknowledged_at);
  return new_public_id;
end $$;
revoke execute on function public.create_acknowledged_presentation from public,anon,authenticated;
grant execute on function public.create_acknowledged_presentation to service_role;
