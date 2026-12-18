-- Execute ONLY on a disposable/staging database with the new migration applied.
-- No outbound provider calls. Roll back all fixtures.
begin;
do $$
declare
 mid uuid:=gen_random_uuid();
 actor uuid:=gen_random_uuid();
 address text:='myememorial-internal-regression@example.invalid';
 test_address text:='myememorial-internal-regression@gmail.com';
 before_reserve integer;
 before_orgs bigint;
 before_messages bigint;
 before_enabled boolean;
 evt text:='regression-'||mid::text;
begin
 if has_table_privilege('anon','public.outreach_test_messages','SELECT')
   or has_table_privilege('authenticated','public.outreach_test_messages','SELECT')
   or has_function_privilege('authenticated','public.outreach_reserve_test(uuid,text,text,uuid)','EXECUTE')
   or has_function_privilege('anon','public.outreach_finish_test(uuid,text)','EXECUTE') then
   raise exception 'Unexpected test access';
 end if;
 select enabled into before_enabled from public.outreach_settings where id=1;
 if before_enabled is distinct from false then raise exception 'Run only with campaign paused'; end if;
 if exists(select 1 from public.outreach_organizations where organization_name='MyEMemorial internal delivery test') then raise exception 'Legacy test still in campaign'; end if;
 before_reserve:=outreach_research.reserve_count();
 select count(*) into before_orgs from public.outreach_organizations;
 select count(*) into before_messages from public.outreach_correspondence;
 if public.outreach_reserve_test(mid,address,'Regression',actor)<>'invalid' then raise exception 'Invalid destination'; end if;
 if public.outreach_reserve_test(mid,test_address,'Regression',actor)<>'reserved' then raise exception 'Test reservation failed'; end if;
 if public.outreach_reserve_test(mid,test_address,'Regression',actor)<>'limited' then raise exception 'Duplicate reservation not rejected'; end if;
 if public.outreach_reserve_test(gen_random_uuid(),test_address,'Regression',actor)<>'limited' then raise exception 'Rate limit failed'; end if;
 perform public.outreach_finish_test(mid,'queued');
 if public.outreach_bulko_event(evt||'-wrong','delivered',mid,address,null,false)<>'test_unmatched' then raise exception 'Mismatched recipient'; end if;
 if (select status from public.outreach_test_messages where id=mid)<>'queued' then raise exception 'Mismatched event changed state'; end if;
 if public.outreach_bulko_event(evt,'delivered',mid,test_address,null,false)<>'test_matched' then raise exception 'Delivery did not match'; end if;
 if public.outreach_bulko_event(evt,'delivered',mid,test_address,null,false)<>'duplicate' then raise exception 'Event replay not rejected'; end if;
 if not exists(select 1 from public.outreach_test_messages where id=mid and status='delivered' and accepted_at is not null and delivery_confirmed_at is not null) then raise exception 'Delivery not persisted'; end if;
 if outreach_research.reserve_count()<>before_reserve or (select count(*) from public.outreach_organizations)<>before_orgs
 or (select count(*) from public.outreach_correspondence)<>before_messages
 or (select enabled from public.outreach_settings where id=1) is distinct from false then raise exception 'Test modified campaign'; end if;
end $$;
rollback;
