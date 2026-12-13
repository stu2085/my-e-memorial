-- Disabled until a separate launch. Lock settings for every reservation and final check.
alter table public.outreach_correspondence add column delivery_confirmed_at timestamptz,
 add column dispatch_slot bigint unique;
create function public.outreach_delivery_stamp() returns trigger language plpgsql set search_path='' as $$
begin
 if new.direction='outgoing' and new.delivery_state='delivered' then
   new.delivery_confirmed_at:=coalesce(new.delivery_confirmed_at,now());
 end if;
 return new;
end $$;
revoke all on function public.outreach_delivery_stamp() from public,anon,authenticated;
create trigger outreach_delivery_stamp before insert or update of delivery_state on public.outreach_correspondence
for each row execute function public.outreach_delivery_stamp();

create function public.outreach_dispatch(reservation uuid default null)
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
 and ((o.status='needs_review' and used<least(5,s.daily_new_limit)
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
create function public.outreach_finish_dispatch(mid uuid,outcome text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare m public.outreach_correspondence%rowtype;
begin
 perform 1 from public.outreach_settings where id=1 for update;
 if outcome='cancelled' then
 update public.outreach_correspondence set status='cancelled',updated_at=now() where id=mid and dispatch_slot is not null and status='pending';
 return found;
 end if;
 if outcome not in ('accepted','uncertain','failed') then return false; end if;
 update public.outreach_correspondence set status=outcome,updated_at=now(),
 delivery_state=case when outcome='accepted' then 'queued' when outcome='failed' then 'failed' end,
 sent_at=case when outcome='accepted' then now() end
 where id=mid and status='sending' and dispatch_slot is not null returning * into m;
 if not found then return false; end if;
 if outcome='accepted' and m.email_type='initial' then
 update public.outreach_organizations set status='contacted' where id=m.organization_id and status='needs_review';
 elsif outcome<>'accepted' then
 update public.outreach_settings set enabled=false,updated_at=now() where id=1;
 end if;
 return true;
end $$;
revoke all on function public.outreach_dispatch(uuid),public.outreach_finish_dispatch(uuid,text) from public,anon,authenticated;
grant execute on function public.outreach_dispatch(uuid),public.outreach_finish_dispatch(uuid,text) to service_role;
