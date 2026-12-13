alter table public.outreach_settings
 add column bulko_test_at timestamptz,
 add column bulko_matched_at timestamptz,
 add column bulko_unmatched_at timestamptz;
alter table public.outreach_correspondence add column bulko_event text;
create table public.outreach_bulko_events(
 event_id text primary key,
 received_at timestamptz not null default now(),
 kind text not null,
 message uuid references public.outreach_correspondence(id) on delete set null,
 outcome text not null
);
alter table public.outreach_bulko_events enable row level security;
revoke all on public.outreach_bulko_events from public,anon,authenticated;
grant select,insert,update on public.outreach_bulko_events to service_role;

create function public.outreach_bulko_event(eid text,kind_in text,mid uuid,recipient text,bounce text,blocked boolean)
returns text language plpgsql security invoker set search_path='' as $$
declare
 m public.outreach_correspondence%rowtype;
 stop_contact boolean;
begin
 if kind_in not in ('test','delivered','bounced','complained','unsubscribed') then raise exception 'Invalid event'; end if;
 perform 1 from public.outreach_settings where id=1 for update;
 if not found then raise exception 'Missing settings'; end if;
 insert into public.outreach_bulko_events(event_id,kind,outcome) values(eid,kind_in,'received') on conflict do nothing;
 if not found then return 'duplicate'; end if;
 if kind_in='test' then
   update public.outreach_settings set bulko_test_at=now() where id=1;
   return 'test';
 end if;
 select * into m from public.outreach_correspondence where id=mid and direction='outgoing'
 and dispatch_slot is not null and lower(trim(to_email))=lower(trim(recipient)) for update;
 if not found or m.status not in ('accepted','sending','uncertain') then
   update public.outreach_settings set bulko_unmatched_at=now() where id=1;
   update public.outreach_bulko_events set outcome='unmatched' where event_id=eid;
   return 'unmatched';
 end if;
 -- Roll back the event ID so a retry can reconcile an in-flight submission.
 if m.status='sending' and m.updated_at>now()-interval '2 minutes' then raise exception 'Submission in progress'; end if;
 update public.outreach_bulko_events set message=m.id,outcome='matched' where event_id=eid;
 update public.outreach_settings set bulko_matched_at=now() where id=1;
 stop_contact:=kind_in in ('complained','unsubscribed') or (kind_in='bounced' and (bounce='hard' or blocked));
 update public.outreach_correspondence set
   bulko_event=case when bulko_event in ('complained','unsubscribed') then bulko_event
     when kind_in='delivered' and (bulko_event='bounced' or delivery_state in ('failed','bounced')) then coalesce(bulko_event,delivery_state)
     else kind_in end,
   delivery_state=case when kind_in='bounced' then 'bounced'
     when kind_in='delivered' and coalesce(delivery_state,'') not in ('failed','bounced')
       and coalesce(bulko_event,'') not in ('complained','unsubscribed') then 'delivered'
     else delivery_state end,
   error_message=case when kind_in='bounced' then 'Bulko bounce: '||coalesce(bounce,'unknown') else error_message end,
   updated_at=now()
 where id=m.id;
 if stop_contact then
   insert into public.outreach_suppressions(email_address,organization_id,reason)
     values(lower(trim(m.to_email)),m.organization_id,'Bulko: '||kind_in) on conflict do nothing;
   update public.outreach_organizations set status='suppressed',review_state='rejected',followup_due_at=null
    where id=m.organization_id or lower(trim(contact_email))=lower(trim(m.to_email));
 end if;
 if kind_in<>'delivered' then
   update public.outreach_correspondence set status='cancelled',updated_at=now() where direction='outgoing'
     and status='pending' and (organization_id=m.organization_id or lower(trim(to_email))=lower(trim(m.to_email)));
   update public.outreach_organizations set followup_due_at=null where id=m.organization_id;
 end if;
 return 'matched';
end $$;
revoke all on function public.outreach_bulko_event(text,text,uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.outreach_bulko_event(text,text,uuid,text,text,boolean) to service_role;
