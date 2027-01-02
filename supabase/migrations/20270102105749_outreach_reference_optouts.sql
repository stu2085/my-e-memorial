-- Correlate explicit opt-outs to our immutable outgoing SMTP Message-ID.
alter table public.outreach_settings add column if not exists alias_reply_checked_at timestamptz;

create or replace function public.outreach_receive_referenced_optout(
  mid text, address text, arrived timestamptz, title text, excerpt text, referenced_id uuid
) returns boolean
language plpgsql security invoker set search_path = ''
as $function$
declare
  org uuid;
  original_address text;
  reply_address text := lower(btrim(address));
begin
  if nullif(btrim(mid),'') is null or reply_address is null
     or length(reply_address)>320 or reply_address !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+[.][^[:space:]@<>]+$'
     or arrived is null or arrived>now()+interval '5 minutes' or referenced_id is null then
    raise exception 'Invalid referenced opt-out';
  end if;
  perform 1 from public.outreach_settings where id=1 for update;
  if not found then raise exception 'No settings'; end if;
  select m.organization_id,lower(btrim(m.to_email))
    into org,original_address
  from public.outreach_correspondence m
  where m.id=referenced_id and m.direction='outgoing'
    and m.email_type in ('initial','followup') and m.status='accepted'
    and m.sent_at is not null and m.sent_at<=arrived;
  if org is null or nullif(original_address,'') is null then return false; end if;
  insert into public.outreach_correspondence
    (organization_id,direction,email_type,from_email,to_email,subject,body,graph_message_id,status,response_category,received_at)
  values(org,'incoming','reply',reply_address,'info@myememorial.com',left(title,300),left(excerpt,1500),mid,'received','unsubscribe',arrived)
  on conflict(graph_message_id) do nothing;
  if not found then return false; end if;
  insert into public.outreach_suppressions(email_address,organization_id,reason)
  select distinct s,org,'Opt-out by email' from unnest(array[original_address,reply_address]) as s
  on conflict (lower(btrim(email_address))) do update
    set organization_id=excluded.organization_id
    where public.outreach_suppressions.organization_id is null;
  update public.outreach_correspondence set status='cancelled',updated_at=now()
    where direction='outgoing' and status='pending'
      and (organization_id=org or lower(btrim(to_email)) in (original_address,reply_address));
  update public.outreach_organizations set followup_due_at=null,manual_followup_date=null,manual_followup_group=null,
    status='suppressed',review_state='rejected' where id=org;
  return true;
end
$function$;
revoke all on function public.outreach_receive_referenced_optout(text,text,timestamptz,text,text,uuid) from public,anon,authenticated;
grant execute on function public.outreach_receive_referenced_optout(text,text,timestamptz,text,text,uuid) to service_role;
