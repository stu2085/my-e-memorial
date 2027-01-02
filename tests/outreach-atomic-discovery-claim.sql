do $test$
declare
 suffix text:=replace(gen_random_uuid()::text,'-','');
 good text:='fixture-funeral-'||suffix||'.org';
 transient text:='fixture-hospice-'||suffix||'.org';
 restricted text:='fixture-memorial-'||suffix||'.org';
 suppressed text:='fixture-grief-'||suffix||'.org';
 raw text:='fixture-unrelated-'||suffix||'.org';
 response jsonb;
begin
 begin
  perform 1 from public.outreach_settings where id=1 for update;
  insert into public.outreach_competitor_domains(domain,website_url,everloved_backlinks,forevermissed_backlinks,source_label,status,checked_at,research_note)
   values(good,'https://'||good||'/',2000000000,2000000000,'Rollback-only fixture','needs_review','2026-12-31T00:00:00Z','Relevant Pennsylvania funeral home; business contact unverified.'),
         (transient,'https://'||transient||'/',1999999999,1999999999,'Rollback-only fixture','pending',null,null),
         (restricted,'https://'||restricted||'/',2147483647,2147483647,'Rollback-only fixture','pending',null,null),
         (suppressed,'https://'||suppressed||'/',2147483647,2147483647,'Rollback-only fixture','pending',null,null),
         (raw,'https://'||raw||'/',2147483647,2147483647,'Rollback-only fixture','pending',null,null);
  insert into public.outreach_bing_contact_attempts(domain,started_at,completed_at,outcome,failure_detail)
    values(transient,now()-interval '26 hours',now()-interval '25 hours','unavailable','relevance_unverified:robots_http_503'),
          (restricted,now()-interval '26 hours',now()-interval '25 hours','unavailable','relevance_unverified:robots_http_403');
  insert into public.outreach_suppressions(email_address,reason) values('info@'||suppressed,'Rollback-only fixture');
  response:=public.outreach_claim_discovery_batch(1);
  if response->>'status'<>'claimed' or response->'rows'->0->>'domain' is distinct from good then raise exception 'Relevant old review not prioritized: %',response->>'status'; end if;
  response:=public.outreach_claim_discovery_batch(1);
  if response->'rows'->0->>'domain' is distinct from transient then raise exception 'Transient retry not selected';end if;
  if not exists(select 1 from public.outreach_bing_contact_attempts where domain=transient and attempt_count=2 and jsonb_array_length(attempt_history)=1 and outcome='started') then raise exception 'Retry history not retained';end if;
  if not exists(select 1 from public.outreach_bing_contact_attempts where domain=restricted and attempt_count=1 and outcome='unavailable') then raise exception 'Restricted source retried';end if;
  if exists(select 1 from public.outreach_bing_contact_attempts where domain in (suppressed,raw)) then raise exception 'Unrelated or suppressed selected before relevant';end if;
  raise sqlstate 'ZX001' using message='Rollback synthetic fixture';
 exception when sqlstate 'ZX001' then null;
 end;
end $test$;
select 'PASS: native claim prioritizes relevant older source, retries transient failure once, preserves access hold, excludes suppression; fixtures rolled back' as test,
has_function_privilege('service_role','public.outreach_claim_discovery_batch(integer)','execute') service_allowed,
has_function_privilege('anon','public.outreach_claim_discovery_batch(integer)','execute') anon_allowed,
has_function_privilege('authenticated','public.outreach_claim_discovery_batch(integer)','execute') authenticated_allowed;