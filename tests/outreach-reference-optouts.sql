do $test$
declare oid uuid:=gen_random_uuid(); msg uuid:=gen_random_uuid(); pend uuid:=gen_random_uuid();
  localpart text:='fixture-'||replace(oid::text,'-','');
  original text:=localpart||'@original.invalid'; alias text:=localpart||'@reply.invalid';
  mid text:='fixture-'||msg::text;
begin
  begin
    insert into public.outreach_organizations(id,organization_name,organization_type,website_url,website_domain,contact_email,status,review_state,followup_due_at)
      values(oid,'Rollback-only fixture','funeral_home','https://'||localpart||'.invalid',localpart||'.invalid',original,'contacted','approved',now());
    insert into public.outreach_correspondence(id,organization_id,direction,email_type,from_email,to_email,subject,status,sent_at)
      values(msg,oid,'outgoing','followup','info@myememorial.com',original,'Following Up — MyEMemorial','accepted',now()-interval '1 hour'),
            (pend,oid,'outgoing','initial','info@myememorial.com',original,'Fixture pending','pending',null);
    insert into public.outreach_suppressions(email_address,reason) values(alias,'Opt-out by email');
    if public.outreach_receive_referenced_optout(mid,alias,now(),'Re: Following Up — MyEMemorial','Unsubscribe',gen_random_uuid()) then raise exception 'Unknown ID accepted'; end if;
    if not public.outreach_receive_referenced_optout(mid,alias,now(),'Re: Following Up — MyEMemorial','Unsubscribe',msg) then raise exception 'Valid reference not processed'; end if;
    if (select count(*) from public.outreach_suppressions where email_address in (alias,original) and organization_id=oid)<>2 then raise exception 'Both addresses not linked'; end if;
    if not exists(select 1 from public.outreach_organizations where id=oid and status='suppressed' and review_state='rejected' and followup_due_at is null) then raise exception 'Organization not suppressed'; end if;
    if not exists(select 1 from public.outreach_correspondence where id=pend and status='cancelled') then raise exception 'Pending message not cancelled'; end if;
    if not exists(select 1 from public.outreach_correspondence where graph_message_id=mid and from_email=alias and response_category='unsubscribe') then raise exception 'Reply not recorded'; end if;
    if public.outreach_receive_referenced_optout(mid,alias,now(),'Re: Following Up — MyEMemorial','Unsubscribe',msg) then raise exception 'Replay not idempotent'; end if;
    raise sqlstate 'ZX001' using message='Rollback all synthetic fixtures';
  exception when sqlstate 'ZX001' then null;
  end;
end $test$;
select 'PASS: alias and original suppressed, org blocked, pending cancelled, unknown and duplicate safely ignored; fixtures rolled back' as test,
has_function_privilege('anon','public.outreach_receive_referenced_optout(text,text,timestamptz,text,text,uuid)','EXECUTE') as anon_execute,
has_function_privilege('authenticated','public.outreach_receive_referenced_optout(text,text,timestamptz,text,text,uuid)','EXECUTE') as authenticated_execute,
has_function_privilege('service_role','public.outreach_receive_referenced_optout(text,text,timestamptz,text,text,uuid)','EXECUTE') as service_execute;