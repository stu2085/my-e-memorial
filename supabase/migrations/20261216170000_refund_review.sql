-- Stripe owns refunds. These records govern access only.
-- Some installations received these fields directly in the SQL editor.
alter table public.memorial_gifts
  add column if not exists amount_refunded integer not null default 0,
  add column if not exists refunded_at timestamptz,
  add column if not exists refund_review_required boolean not null default false;

create table public.memorial_upgrade_payments (
  intent text primary key,
  checkout_id text unique not null,
  memorial_id bigint not null,
  original_plan text not null,
  purchased_plan text not null,
  paid integer not null check (paid > 0),
  refunded integer not null check (refunded between 0 and paid),
  purchased_at timestamptz not null,
  refunded_at timestamptz,
  applied_at timestamptz
);
create table public.memorial_refund_decisions (
  reference text not null,
  refunded integer not null,
  memorial_id bigint,
  decision text not null check (decision in ('restore','restrict','retain')),
  reason text not null check (length(trim(reason)) between 5 and 500),
  actor uuid not null,
  decided_at timestamptz not null default now(),
  before_state jsonb not null,
  after_state jsonb not null,
  primary key (reference, refunded)
);
alter table public.memorial_upgrade_payments enable row level security;
alter table public.memorial_refund_decisions enable row level security;
revoke all on public.memorial_upgrade_payments, public.memorial_refund_decisions from public, anon, authenticated, service_role;
grant select, insert, update on public.memorial_upgrade_payments to service_role;
grant select, insert on public.memorial_refund_decisions to service_role;

-- Both checkout verification and the webhook serialize on the same memorial.
create function public.sync_memorial_upgrade(
  p_intent text, p_checkout text, p_id bigint, p_original text, p_plan text,
  p_paid integer, p_refunded integer, p_created timestamptz, p_owner uuid
) returns text language plpgsql set search_path = '' as $$
declare
  m public.memorials%rowtype;
  u public.memorial_upgrade_payments%rowtype;
begin
  select * into m from public.memorials where id=p_id for update;
  insert into public.memorial_upgrade_payments as t
    (intent,checkout_id,memorial_id,original_plan,purchased_plan,paid,refunded,purchased_at,refunded_at)
    values (p_intent,p_checkout,p_id,p_original,p_plan,p_paid,p_refunded,p_created,
      case when p_refunded>0 then now() end)
    on conflict (intent) do update set
      refunded=greatest(t.refunded,excluded.refunded),
      refunded_at=case when excluded.refunded>t.refunded then now() else t.refunded_at end
    where (t.checkout_id,t.memorial_id,t.original_plan,t.purchased_plan,t.paid)
      = (p_checkout,p_id,p_original,p_plan,p_paid)
    returning * into u;
  if not found then raise exception 'Payment mismatch'; end if;
  if u.refunded>0 then return 'refunded'; end if;
  if p_owner is null or m.owner_id is distinct from p_owner or m.plan is null
    or m.plan not in (p_original,p_plan) then return 'changed'; end if;
  if u.applied_at is not null then
    return case when m.plan=p_plan then 'existing' else 'changed' end;
  end if;
  if m.plan=p_original or (p_original='free' and m.payment_status is distinct from 'paid') then
    update public.memorials set plan=p_plan,
      payment_status=case when p_original='free' then 'paid' else payment_status end,
      payment_source=case when p_original='free' then 'stripe' else payment_source end
      where id=p_id;
  end if;
  update public.memorial_upgrade_payments set applied_at=now() where intent=p_intent;
  return case when m.plan=p_plan then 'existing' else 'applied' end;
end $$;

create view public.memorial_refund_queue with (security_invoker=true) as
with refunds as (
  select 'gift:'||id as reference, 'Gift' as kind, memorial_id, plan as original_plan,
    plan as purchased_plan, amount_paid as paid, amount_refunded as refunded, refunded_at
  from public.memorial_gifts where amount_refunded>0 and
    (refund_review_required or memorial_id is not null or claimed_at is not null)
  union all
  select 'upgrade:'||intent,'Upgrade',memorial_id,original_plan,purchased_plan,paid,refunded,refunded_at
  from public.memorial_upgrade_payments where refunded>0
)
select r.*,m.full_name,m.plan,m.payment_status,m.is_published,m.is_draft,
  coalesce(r.kind='Upgrade' and m.plan=r.purchased_plan and r.original_plan<>'free'
    and m.payment_status='paid' and not exists (
      select 1 from public.memorial_gifts g where g.memorial_id=m.id and g.status='refunded'
    ) and not exists (
      select 1 from public.memorial_upgrade_payments u where u.memorial_id=m.id
        and u.purchased_plan=r.original_plan and u.refunded=u.paid
    ),false) as can_restore
from refunds r left join public.memorials m on m.id=r.memorial_id
where not exists (select 1 from public.memorial_refund_decisions d
  where d.reference=r.reference and d.refunded=r.refunded);
revoke all on public.memorial_refund_queue from public,anon,authenticated;
grant select on public.memorial_refund_queue to service_role;

create function public.resolve_memorial_refund(p_snapshot jsonb,p_decision text,p_reason text,p_actor uuid)
returns text language plpgsql set search_path = '' as $$
declare
  q public.memorial_refund_queue%rowtype;
  mid bigint := (p_snapshot->>'memorial_id')::bigint;
  slug_value text;
  result_state jsonb;
begin
  select slug into slug_value from public.memorials where id=mid for update;
  perform 1 from public.memorial_gifts where memorial_id=mid or 'gift:'||id=p_snapshot->>'reference' for update;
  select * into q from public.memorial_refund_queue where reference=p_snapshot->>'reference';
  if not found or (to_jsonb(q)-'refunded_at') is distinct from (p_snapshot-'refunded_at') then raise exception 'Refresh review'; end if;
  if p_decision='restore' and not q.can_restore then raise exception 'Cannot restore'; end if;
  if p_decision in ('restrict','restore') then
    update public.memorials set
      plan=case when p_decision='restore' then q.original_plan else 'free' end,
      payment_status=case when p_decision='restore' then payment_status else 'free' end,
      payment_source=case when p_decision='restore' then payment_source else 'free_plan' end,
      is_published=false,is_draft=true
    where id=mid;
    if not found then raise exception 'Missing memorial'; end if;
  end if;
  if q.kind='Gift' then
    update public.memorial_gifts set refund_review_required=false where 'gift:'||id=q.reference;
  end if;
  select jsonb_build_object('plan',plan,'payment_status',payment_status,'payment_source',payment_source,
    'is_published',is_published,'is_draft',is_draft) into result_state from public.memorials where id=mid;
  insert into public.memorial_refund_decisions(reference,refunded,memorial_id,decision,reason,actor,before_state,after_state)
    values(q.reference,q.refunded,mid,p_decision,trim(p_reason),p_actor,to_jsonb(q),coalesce(result_state,'{}'));
  return slug_value;
end $$;

-- A duplicate gift notification must not reopen a completed review.
create or replace function public.record_gift_refund(p_payment_intent text,p_amount_refunded integer,
  p_full_refund boolean,p_refunded_at timestamptz) returns void language sql set search_path='' as $$
  update public.memorial_gifts set amount_refunded=greatest(amount_refunded,p_amount_refunded),
    refunded_at=greatest(refunded_at,p_refunded_at),
    refund_review_required=refund_review_required or
      ((status='claimed' or claimed_at is not null or memorial_id is not null)
        and p_amount_refunded>coalesce(amount_refunded,0)),
    status=case when p_full_refund then 'refunded' else status end,
    delivery_retry_at=case when p_full_refund then null else delivery_retry_at end
  where stripe_payment_intent_id=p_payment_intent and p_amount_refunded>0
    and (p_amount_refunded>coalesce(amount_refunded,0) or (p_full_refund and status<>'refunded'));
$$;
revoke execute on function public.sync_memorial_upgrade, public.resolve_memorial_refund, public.record_gift_refund from public,anon,authenticated;
grant execute on function public.sync_memorial_upgrade, public.resolve_memorial_refund, public.record_gift_refund to service_role;
