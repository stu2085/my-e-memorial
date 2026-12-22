-- Execute only in the same rollback-only transaction as qualification-queue.proposed.sql.
-- The intentional exception at the end aborts every test change.
do $test$
<<test_case>>
declare k uuid:=gen_random_uuid(); k2 uuid:=gen_random_uuid(); k3 uuid:=gen_random_uuid(); base public.outreach_research_candidates%rowtype; b jsonb; evidence jsonb; r text; s text; before_n int; after_n int; sent int; st int;
begin
 before_n:=outreach_research.reserve_count();
 select * into base from public.outreach_research_candidates where source_key='weekly_national' and organization_type='genealogy' limit 1;
 if not found then raise exception 'missing fixture'; end if;
 b:=to_jsonb(base)||jsonb_build_object('id',k,'source_record_id',k::text,'organization_name','Rollback queue fixture '||k::text,'website_url','https://qual-test.invalid/','status','needs_review','qualification_result',null,'source_provenance',jsonb_build_array(jsonb_build_object('source','https://independent.invalid/list','evidence','https://qual-test.invalid/research','fit','Synthetic family history educational resource for rollback testing only.')),'country','US','source_release',date_trunc('week',now() at time zone 'America/New_York')::date::text);
 insert into public.outreach_research_candidates select (jsonb_populate_record(null::public.outreach_research_candidates,b)).*;
 if not exists(select 1 from outreach_research.qualification_jobs where candidate_id=k and state='needs_evidence') then raise exception 'event registration failed'; end if;
 r:=outreach_research.process_qualification_job(k);
 if r<>'evidence_required' then raise exception 'missing evidence result %',r; end if;
 evidence:=jsonb_build_object('verified',true,'terms_checked',true,'website','https://qual-test.invalid/','email','info@qual-test.invalid','contact_url','https://qual-test.invalid/contact','identity_url','https://independent.invalid/list','relevance_url','https://qual-test.invalid/research','basis','Synthetic verified test evidence for transaction rollback only.','fit','Synthetic test relevance only for family history education.');
 r:=outreach_research.submit_qualification_evidence(k,evidence||jsonb_build_object('terms_checked',false));
 if r<>'hold_evidence' then raise exception 'terms result %',r; end if;
 r:=outreach_research.submit_qualification_evidence(k,evidence||jsonb_build_object('email','personal@qual-test.invalid'));
 if r<>'hold_evidence' then raise exception 'role result %',r; end if;
 insert into public.outreach_research_candidates select (jsonb_populate_record(null::public.outreach_research_candidates,b||jsonb_build_object('id',k2,'source_record_id',k2::text,'website_url','https://blocked-queue.invalid/','organization_name','Rollback hold fixture '||k2::text,'qualification_result',jsonb_build_object('reason','website_terms_restrict_automation')))).*;
 if not exists(select 1 from outreach_research.qualification_jobs j where j.candidate_id=k2 and j.state='held' and j.result='hold_permission') then raise exception 'initial hold not queued'; end if;
 r:=outreach_research.submit_qualification_evidence(k2,evidence);
 if r<>'hold_permission' then raise exception 'permission result %',r; end if;
 update public.outreach_research_candidates set status='rejected' where id=k2;
 if not exists(select 1 from outreach_research.qualification_jobs j where j.candidate_id=k2 and j.state='completed' and j.result='already_rejected') then raise exception 'direct status synchronization failed'; end if;
 r:=outreach_research.submit_qualification_evidence(k,evidence);
 if r<>'auto_approved' then raise exception 'qualification result %',r; end if;
 if not exists(select 1 from outreach_research.qualification_jobs j where j.candidate_id=k and j.state='completed' and j.result='auto_approved' and j.evidence is null) then raise exception 'missing completed queue status'; end if;
 if not exists(select 1 from public.outreach_organizations where website_domain='qual-test.invalid' and review_state='approved' and draft_subject<>'' and draft_body<>'') then raise exception 'missing approved draft'; end if;
 if not exists(select 1 from public.outreach_research_candidates where id=k and status='processed') then raise exception 'candidate not processed'; end if;
 r:=outreach_research.submit_qualification_evidence(k,evidence);
 if r<>'not_pending' then raise exception 'repeat result %',r; end if;
 insert into public.outreach_research_candidates select (jsonb_populate_record(null::public.outreach_research_candidates,b||jsonb_build_object('id',k3,'source_record_id',k3::text,'website_url','https://drain-queue.invalid/','organization_name','Rollback queue fixture drain '||k3::text,'source_provenance',jsonb_build_array(jsonb_build_object('source','https://independent.invalid/list','evidence','https://drain-queue.invalid/research','fit','Synthetic family history educational resource for rollback testing only.'))))).*;
 update outreach_research.qualification_jobs set state='ready',evidence=test_case.evidence||jsonb_build_object('website','https://drain-queue.invalid/','email','info@drain-queue.invalid','contact_url','https://drain-queue.invalid/contact','relevance_url','https://drain-queue.invalid/research'),evidence_received_at=now() where candidate_id=k3;
 select d.result into r from outreach_research.drain_qualification_jobs(10) d where d.candidate_id=k3;
 if r is distinct from 'auto_approved' then raise exception 'drain result %',r; end if;
 select count(*) into sent from public.outreach_correspondence where lower(to_email) in ('info@qual-test.invalid','info@drain-queue.invalid');
 after_n:=outreach_research.reserve_count();
 if after_n<>before_n+2 or sent<>0 then raise exception 'reserve/sending check % %',after_n,sent; end if;
 if has_table_privilege('anon','outreach_research.qualification_jobs','select') or has_table_privilege('authenticated','outreach_research.qualification_jobs','select') or has_function_privilege('service_role','outreach_research.submit_qualification_evidence(uuid,jsonb)','execute') then raise exception 'unexpected privilege'; end if;
 raise exception 'INTENTIONAL ROLLBACK: all tests passed; registration, missing evidence, permission check, role check, immediate approval, duplicate prevention, recovery drain, zero correspondence, restricted privileges; reserve % -> %',before_n,after_n;
end $test$;