-- Internal test submissions never enter outreach organizations, correspondence or reserve.
-- Apply before deploying the admin UI. No setting is enabled by this migration.
create table public.outreach_test_messages (
 id uuid primary key,
 recipient text not null check (recipient ~ '^[a-z0-9._+-]+@(gmail[.]com|hotmail[.]com)$'),
 subject text not null,
 status text not null check (status in ('sending','queued','failed','uncertain','delivered','bounced','complained','unsubscribed')),
 created_at timestamptz not null default now(),
 accepted_at timestamptz,
 delivery_confirmed_at timestamptz,
 bulko_event text,
 requested_by uuid,
 legacy_record jsonb,
 legacy_organization jsonb
);
alter table public.outreach_test_messages enable row level security;
revoke all on public.outreach_test_messages from public,anon,authenticated;
grant select,insert,update on public.outreach_test_messages to service_role;
create index outreach_test_messages_created_idx on public.outreach_test_messages(created_at desc);
alter table public.outreach_bulko_events add column test_message uuid references public.outreach_test_messages(id);

-- Move the explicitly named legacy internal test; preserve original records and event linkage.
-- Abort rather than affect unrelated records if the legacy data has changed.
do $$
declare o public.outreach_organizations%rowtype; m public.outreach_correspondence%rowtype;
begin
 for o in select * from public.outreach_organizations where organization_name='MyEMemorial internal delivery test' for update loop
   if exists(select 1 from public.outreach_backlinks where organization_id=o.id)
      or exists(select 1 from public.outreach_suppressions where organization_id=o.id)
      or (select count(*) from public.outreach_correspondence where organization_id=o.id)<>1 then
     raise exception 'Legacy internal test has unexpected related records; review before migrating';
   end if;
   select * into strict m from public.outreach_correspondence where organization_id=o.id for update;
   if m.direction<>'outgoing' or m.email_type<>'initial' or m.dispatch_slot is null or m.dispatch_slot>=0
      or m.status<>'accepted' or m.delivery_state not in ('queued','delivered','failed','bounced')
      or m.delivery_state is null or lower(trim(m.to_email))<>lower(trim(o.contact_email)) then
     raise exception 'Legacy internal test does not match expected record';
   end if;
   insert into public.outreach_test_messages(id,recipient,subject,status,created_at,accepted_at,delivery_confirmed_at,bulko_event,legacy_record,legacy_organization)
    values(m.id,lower(trim(m.to_email)),m.subject,m.delivery_state,m.created_at,m.sent_at,m.delivery_confirmed_at,m.bulko_event,to_jsonb(m),to_jsonb(o));
   update public.outreach_bulko_events set test_message=m.id,message=null,outcome='test_matched' where message=m.id;
   delete from public.outreach_correspondence where id=m.id;
   delete from public.outreach_organizations where id=o.id;
 end loop;
end $$;

create function public.outreach_reserve_test(mid uuid,destination text,title text,actor uuid)
returns text language plpgsql security invoker set search_path='' as $$
declare paused boolean;
begin
 -- Serialize concurrent test requests and cap them separately from campaign dispatch.
 perform pg_advisory_xact_lock(hashtext('outreach_reserve_test'));
 select not enabled into paused from public.outreach_settings where id=1 for share;
 if paused is distinct from true then return 'not_paused'; end if;
 if mid is null or actor is null or destination is null
   or destination !~ '^[a-z0-9._+-]+@(gmail[.]com|hotmail[.]com)$'
   or length(destination)>254 or title is null or length(title) not between 1 and 300
   or title ~ '[[:cntrl:]]' then return 'invalid'; end if;
 if exists(select 1 from public.outreach_suppressions where lower(trim(email_address))=destination) then
   return 'suppressed';
 end if;
 if exists(select 1 from public.outreach_correspondence where id=mid)
    or exists(select 1 from public.outreach_test_messages where id=mid
    or (recipient=destination and created_at>now()-interval '10 minutes'))
    or (select count(*) from public.outreach_test_messages where created_at>now()-interval '24 hours')>=4 then
   return 'limited';
 end if;
 insert into public.outreach_test_messages(id,recipient,subject,status,requested_by)
 values(mid,destination,title,'sending',actor);
 return 'reserved';
end $$;
revoke all on function public.outreach_reserve_test(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.outreach_reserve_test(uuid,text,text,uuid) to service_role;

create function public.outreach_finish_test(mid uuid,outcome text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if outcome not in ('queued','failed','uncertain') then raise exception 'Invalid test outcome'; end if;
 update public.outreach_test_messages set status=case when status='sending' then outcome else status end,
   accepted_at=case when outcome='queued' then coalesce(accepted_at,now()) else accepted_at end
 where id=mid and status in ('sending','delivered','bounced','complained','unsubscribed');
 if not found then raise exception 'Test reservation not found'; end if;
end $$;
revoke all on function public.outreach_finish_test(uuid,text) from public,anon,authenticated;
grant execute on function public.outreach_finish_test(uuid,text) to service_role;

create or replace function public.outreach_bulko_event(eid text,kind_in text,mid uuid,recipient text,bounce text,blocked boolean)
returns text language plpgsql security invoker set search_path='' as $$
declare
 m public.outreach_correspondence%rowtype;
 test_mail public.outreach_test_messages%rowtype;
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
 -- A signed, exact message-ID/recipient match is isolated from campaign state.
 select * into test_mail from public.outreach_test_messages where id=mid for update;
 if found then
   if lower(trim(recipient)) is distinct from test_mail.recipient then
     update public.outreach_bulko_events set outcome='test_unmatched' where event_id=eid;
     return 'test_unmatched';
   end if;
   update public.outreach_bulko_events set test_message=test_mail.id,outcome='test_matched' where event_id=eid;
   update public.outreach_test_messages set
     status=case when status in ('complained','unsubscribed') then status
       when kind_in='delivered' and status in ('bounced','failed') then status else kind_in end,
     bulko_event=case when bulko_event in ('complained','unsubscribed') then bulko_event
       when kind_in='delivered' and status in ('bounced','failed') then bulko_event else kind_in end,
     delivery_confirmed_at=case when kind_in='delivered' and status not in ('bounced','failed','complained','unsubscribed')
       then coalesce(delivery_confirmed_at,now()) else delivery_confirmed_at end
   where id=test_mail.id;
   return 'test_matched';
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


-- Align existing dispatcher ceiling with the previously approved 10/day; pause unchanged.
create or replace function public.outreach_dispatch(reservation uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 s public.outreach_settings%rowtype;
 local_time timestamp:=now() at time zone 'America/New_York';
 slot bigint:=floor(extract(epoch from now())/1800);
 used int;
 item record;
 mid uuid;
begin
 select * into s from public.outreach_settings where id=1 for update;
 if not found or not s.enabled or not s.weekdays_only or s.timezone<>'America/New_York'
 or extract(isodow from local_time)>5 or extract(hour from local_time) not between 9 and 16
 or s.reply_checked_at is null or s.reply_checked_at<now()-interval '10 minutes' or s.reply_checked_at>now()
 or s.reply_check_failed_at>=s.reply_checked_at
 or nullif(trim(s.business_mailing_address),'') is null or nullif(trim(s.sender_name),'') is null
 or nullif(trim(s.business_name),'') is null or s.unsubscribe_footer is null or s.unsubscribe_footer not ilike '%unsubscribe%'
 then return null; end if;
 -- Never retry a possibly submitted message. Stop until the outcome is reconciled.
 if exists(select from public.outreach_correspondence where direction='outgoing' and status in ('sending','uncertain')) then return null; end if;
 if reservation is null and exists(select from public.outreach_correspondence where dispatch_slot=slot) then return null; end if;
 select count(*) into used from public.outreach_correspondence where direction='outgoing' and email_type='initial'
 and (coalesce(sent_at,created_at) at time zone 'America/New_York')::date=local_time::date
 and status<>'cancelled' and id is distinct from reservation;
 for item in
 with candidates as (
 select o.*,case when o.status='contacted' then 'followup' else 'initial' end kind
 from public.outreach_organizations o
 where o.review_state='approved' and o.contact_verified_at is not null
 and o.contact_source_url like 'https://%' and o.contact_email ~ '^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}$'
 and o.manual_followup_date is null and o.reviewed_at is not null
 and (reservation is null or exists(select from public.outreach_correspondence r where r.id=reservation and r.organization_id=o.id and r.status='pending' and r.dispatch_slot=slot and r.created_at>=now()-interval '60 seconds'))
 and not exists(select from public.outreach_suppressions b where b.organization_id=o.id or lower(trim(b.email_address))=lower(o.contact_email))
 and not exists(select from public.outreach_backlinks l where l.organization_id=o.id and (l.status='active' or l.first_verified_at is not null))
 and not exists(select from public.outreach_correspondence m where m.organization_id=o.id and m.id is distinct from reservation
 and (m.direction='incoming' or m.email_type='followup' or m.status<>'accepted' or m.delivery_state in ('failed','bounced')))
 and ((o.status='needs_review' and used<least(10,s.daily_new_limit)
 and not exists(select from public.outreach_correspondence m where m.organization_id=o.id and m.id is distinct from reservation))
 or (o.status='contacted' and s.max_followups=1 and s.followup_days=7
 and exists(select from public.outreach_correspondence m where m.organization_id=o.id and m.direction='outgoing' and m.email_type='initial'
 and m.status='accepted' and m.delivery_state='delivered' and m.sent_at is not null and lower(m.to_email)=lower(o.contact_email)
 and m.delivery_confirmed_at<=now()-interval '168 hours')))
 ), rendered as (
 select c.id,c.kind,c.contact_email,c.reviewed_at,t.id template_id,
 case when c.kind='initial' then c.draft_subject else replace(replace(replace(t.subject_template,'[Contact Name]',coalesce(nullif(c.contact_name,''),'Team')),'[Organization Name]',c.organization_name),'**','') end subj,
 case when c.kind='initial' then c.draft_body else replace(replace(replace(t.body_template,'[Contact Name]',coalesce(nullif(c.contact_name,''),'Team')),'[Organization Name]',c.organization_name),'**','') end msg
 from candidates c join public.outreach_templates t on t.organization_type=c.organization_type and t.email_type=c.kind
 and t.approved_at is not null and t.active
 where not exists(select from public.outreach_templates t2 where t2.organization_type=t.organization_type and t2.email_type=t.email_type and t2.approved_at is not null and t2.active and t2.id<>t.id)
 )
 select *, msg||E'\n\nWarm regards,\n'||s.sender_name||E'\n'||s.business_name||E'\n'||s.business_mailing_address||E'\n\n'||s.unsubscribe_footer as full_body
 from rendered where length(trim(subj)) between 1 and 300 and length(trim(msg)) between 1 and 20000
 and subj !~ '[[:cntrl:]]' and (subj||msg) !~ '\[[^]]+\]' and position(s.unsubscribe_footer in msg)=0
 order by (kind='initial') desc,reviewed_at,id limit 1
 loop
 if reservation is null then
 insert into public.outreach_correspondence(organization_id,template_id,direction,email_type,from_email,to_email,subject,body,status,dispatch_slot,created_at)
 values(item.id,item.template_id,'outgoing',item.kind,'info@outreach.myememorial.com',item.contact_email,item.subj,item.full_body,'pending',slot,now())
 on conflict do nothing returning id into mid;
 if mid is null then return null; end if;
 return jsonb_build_object('id',mid);
 end if;
 update public.outreach_correspondence set status='sending',updated_at=now()
 where id=reservation and status='pending' and organization_id=item.id and template_id=item.template_id
 and email_type=item.kind and to_email=item.contact_email and subject=item.subj and body=item.full_body returning id into mid;
 if mid is null then return null; end if;
 return jsonb_build_object('id',mid,'to',item.contact_email,'subject',item.subj,'text',item.full_body);
 end loop;
 return null;
end $$;
