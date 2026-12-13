alter table public.outreach_settings
 add column reply_checked_at timestamptz,
 add column reply_check_failed_at timestamptz;

-- Re-check the recipient and timestamp under the same lock as admin actions.
create function public.outreach_receive_reply(mid text, address text, arrived timestamptz, title text, excerpt text, category text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 org uuid;
begin
 if nullif(btrim(mid),'') is null or category is null or category not in ('review','interested','unsubscribe','automatic')
    or arrived is null or arrived>now()+interval '5 minutes' then raise exception 'Invalid reply'; end if;
 perform 1 from public.outreach_settings where id=1 for update;
 if not found then raise exception 'No settings'; end if;
 select o.id into org from public.outreach_organizations o
 join public.outreach_correspondence m on o.id=m.organization_id
 where m.direction='outgoing' and m.email_type='initial' and m.status='accepted'
 and lower(trim(m.to_email))=address and lower(trim(o.contact_email))=address
 and m.sent_at<=arrived order by m.sent_at desc limit 1;
 if org is null then return false; end if;
 insert into public.outreach_correspondence
 (organization_id,direction,email_type,from_email,to_email,subject,body,graph_message_id,status,response_category,received_at)
 values(org,'incoming',case when category='automatic' then 'automatic_reply' else 'reply' end,address,
 'info@myememorial.com',left(title,300),left(excerpt,1500),mid,'received',category,arrived)
 on conflict(graph_message_id) do nothing;
 if not found then return false; end if;
 update public.outreach_correspondence set status='cancelled',updated_at=now()
 where direction='outgoing' and status='pending' and (organization_id=org or lower(trim(to_email))=address);
 if category='unsubscribe' then
 insert into public.outreach_suppressions(email_address,organization_id,reason)
 values(address,org,'Opt-out by email') on conflict do nothing;
 end if;
 update public.outreach_organizations set followup_due_at=null,
 status=case when category='unsubscribe' or status='suppressed' then 'suppressed'
 when status in ('backlink_added','declined','interested') then status
 when category='interested' then 'interested' else 'responded' end,
 review_state=case when category='unsubscribe' then 'rejected' else review_state end
 where id=org;
 return true;
end $$;
revoke all on function public.outreach_receive_reply(text,text,timestamptz,text,text,text) from public,anon,authenticated;
grant execute on function public.outreach_receive_reply(text,text,timestamptz,text,text,text) to service_role;
