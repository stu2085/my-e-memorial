-- Phase 1: private, event-driven qualification queue. No HTTP, mail, or paid service.
-- A trusted verifier must supply current evidence; this is not an evidence collector.
create table outreach_research.qualification_jobs (
  candidate_id uuid primary key references public.outreach_research_candidates(id) on delete cascade,
  state text not null default 'needs_evidence' check (state in ('needs_evidence','ready','waiting_capacity','held','completed','error')),
  evidence jsonb,
  evidence_received_at timestamptz,
  attempts integer not null default 0 check (attempts>=0),
  result text not null default 'evidence_required',
  updated_at timestamptz not null default now(),
  check (evidence is null or jsonb_typeof(evidence)='object')
);
alter table outreach_research.qualification_jobs enable row level security;
revoke all on outreach_research.qualification_jobs from public,anon,authenticated,service_role;

create function outreach_research.register_qualification_job() returns trigger
language plpgsql security definer set search_path='' as $q$
begin
  if new.status in ('processed','rejected') then
    update outreach_research.qualification_jobs set state='completed',result='already_'||new.status,evidence=null,updated_at=now()
      where candidate_id=new.id and state<>'completed';
  elsif new.status in ('pending','needs_review') then
    insert into outreach_research.qualification_jobs(candidate_id,state,result)
    values(new.id,
      case when coalesce(new.qualification_result->>'reason','') in ('website_terms_permission_required','website_permission_unconfirmed','website_terms_restrict_automation') then 'held' else 'needs_evidence' end,
      case when coalesce(new.qualification_result->>'reason','') in ('website_terms_permission_required','website_permission_unconfirmed','website_terms_restrict_automation') then 'hold_permission' else 'evidence_required' end)
    on conflict(candidate_id) do nothing;
    if coalesce(new.qualification_result->>'reason','') in ('website_terms_permission_required','website_permission_unconfirmed','website_terms_restrict_automation') then
      update outreach_research.qualification_jobs set state='held',result='hold_permission',evidence=null,updated_at=now() where candidate_id=new.id;
    end if;
  end if;
  return new;
end $q$;
-- Private narrowly scoped definer trigger permits existing service-side import roles to insert candidates without queue privileges. No user identity is accepted. The private function is not callable by API roles.
-- Candidate-first, job-second locking also synchronizes existing qualification routines and protected holds.
create trigger outreach_register_qualification_job after insert or update of status,qualification_result on public.outreach_research_candidates
for each row execute function outreach_research.register_qualification_job();
insert into outreach_research.qualification_jobs(candidate_id,state,result)
select id,
  case when coalesce(qualification_result->>'reason','') in ('website_terms_permission_required','website_permission_unconfirmed','website_terms_restrict_automation') then 'held' else 'needs_evidence' end,
  case when coalesce(qualification_result->>'reason','') in ('website_terms_permission_required','website_permission_unconfirmed','website_terms_restrict_automation') then 'hold_permission' else 'evidence_required' end
from public.outreach_research_candidates where status in ('pending','needs_review')
on conflict(candidate_id) do nothing;

create function outreach_research.process_qualification_job(p_candidate uuid) returns text
language plpgsql security invoker set search_path='' as $q$
declare
 c public.outreach_research_candidates%rowtype;
 j outreach_research.qualification_jobs%rowtype;
 e jsonb; d text; a text; u text; i text; r text; site text; v text; f text; n text; t text; title text;
 outcome text;
begin
 -- Keep lock order consistent with the existing qualification routines.
 perform 1 from public.outreach_settings where id=1 for share;
 select * into c from public.outreach_research_candidates where id=p_candidate for update;
 if not found then return 'not_pending'; end if;
 select * into j from outreach_research.qualification_jobs where candidate_id=p_candidate for update;
 if not found then return 'not_queued'; end if;
 if c.status in ('processed','rejected') then
   update outreach_research.qualification_jobs set state='completed',result='already_'||c.status,evidence=null,updated_at=now() where candidate_id=p_candidate;
   return 'already_'||c.status;
 end if;
 if coalesce(c.qualification_result->>'reason','') in ('website_terms_permission_required','website_permission_unconfirmed','website_terms_restrict_automation') then
   update outreach_research.qualification_jobs set state='held',result='hold_permission',evidence=null,updated_at=now() where candidate_id=p_candidate;
   return 'hold_permission';
 end if;
 if j.state not in ('ready','waiting_capacity') then return j.result; end if;
 if j.evidence_received_at is null or j.evidence_received_at < now()-interval '7 days' then outcome:='hold_stale_evidence';
 elsif c.country is distinct from 'US' or c.status<>'needs_review' then outcome:='hold_identity';
 else
   perform pg_advisory_xact_lock(hashtext('outreach_research.prepare_draft'));
   e:=j.evidence; site:=e->>'website'; a:=e->>'email'; u:=e->>'contact_url'; i:=e->>'identity_url'; r:=e->>'relevance_url'; v:=e->>'basis'; f:=e->>'fit'; n:=e->>'professional_name'; t:=e->>'professional_title'; title:=e->>'resource_title'; d:=outreach_research.domain_of(site);
   if e->'verified' is distinct from 'true'::jsonb or e->'terms_checked' is distinct from 'true'::jsonb
     or site is null or site !~ '^https://[A-Za-z0-9.-]+/$'
     or d is null or d !~ '^[a-z0-9.-]+[.][a-z]{2,}$'
     or i is null or i !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$' or outreach_research.domain_of(i) is not distinct from d
     or r is null or r !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$' or outreach_research.domain_of(r) is distinct from d
     or u is null or u !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$' or outreach_research.domain_of(u) is distinct from d
     or coalesce(length(trim(v)),0) not between 20 and 400 or v ~ '[[:cntrl:]@]'
     or coalesce(length(trim(f)),0) not between 20 and 400 or f ~ '[[:cntrl:]@]'
     or a is null or a<>lower(trim(a))
     or (n is null)<>(t is null)
     or (n is null and a !~ '^(info|office|admin|administration|marketing|communications|communityrelations|partnerships|outreach|publicrelations|media|contact|hello|general|business)@[a-z0-9-]+([.][a-z0-9-]+)*[.][a-z]{2,}$')
     or (n is not null and not outreach_research.professional_contact_valid(d,a,n,t))
   then outcome:='hold_evidence';
   elsif c.source_key='weekly_national' and (outreach_research.domain_of(c.website_url) is distinct from d or c.source_provenance->0->>'source' is distinct from i or c.source_provenance->0->>'evidence' is distinct from r) then outcome:='hold_source_mismatch';
   elsif coalesce((public.outreach_check_recipient_conflicts(d,a)->>'blocked')::boolean,true)
     or exists(select 1 from public.outreach_organizations o where lower(trim(o.organization_name))=lower(trim(c.organization_name)))
     or exists(select 1 from public.outreach_research_candidates x where x.id<>c.id and x.status<>'rejected' and (outreach_research.domain_of(x.website_url)=d or lower(trim(x.organization_name))=lower(trim(c.organization_name))))
     or exists(select 1 from public.outreach_suppressions x where lower(split_part(trim(x.email_address),'@',2)) in (d,split_part(a,'@',2)))
     or exists(select 1 from public.outreach_backlinks x where outreach_research.domain_of(x.source_url)=d)
     or exists(select 1 from public.outreach_correspondence x where lower(split_part(trim(x.from_email),'@',2)) in (d,split_part(a,'@',2)) or lower(split_part(trim(x.to_email),'@',2)) in (d,split_part(a,'@',2)))
   then outcome:='hold_duplicate_or_blocked';
   elsif exists(select 1 from (values ('initial'),('followup')) k(kind) where 1<>(select count(*) from public.outreach_templates x where x.organization_type=c.organization_type and x.email_type=k.kind and x.active and x.approved_at is not null)) then outcome:='hold_template';
   else
     -- The existing private routines retain the reserve and auto-approval gates.
     begin
       if c.source_key='weekly_national' then
         if n is not null then outcome:=outreach_research.prepare_professional_draft(c.id,a,u,v,n,t,title);
         elsif c.organization_type='memorial_resource' then outcome:=outreach_research.prepare_draft(c.id,a,u,v,title);
         else outcome:=outreach_research.prepare_draft(c.id,a,u,v); end if;
       elsif c.source_key in ('pa_overture_funeral_home_2026_11_18_0','ny_overture_pilot_2026_11_18_0','pa_senior_living') then
         if n is not null then outcome:=outreach_research.prepare_legacy_professional_draft(c.id,site,i,r,u,a,f,v,n,t);
         else outcome:=outreach_research.prepare_legacy_draft(c.id,site,i,r,u,a,f,v); end if;
       else outcome:='hold_unsupported_source'; end if;
     exception when others then outcome:='error_'||sqlstate; end;
   end if;
 end if;
 update outreach_research.qualification_jobs
 set state=case when outcome in ('auto_approved','draft') then 'completed' when outcome in ('reserve_full','paused') then 'waiting_capacity' when left(outcome,6)='error_' then 'error' else 'held' end,
 result=coalesce(outcome,'error_no_result'),attempts=attempts+1,
 evidence=case when outcome in ('reserve_full','paused') or left(outcome,6)='error_' then evidence else null end,
 updated_at=now() where candidate_id=p_candidate;
 return outcome;
end $q$;

create function outreach_research.submit_qualification_evidence(p_candidate uuid,p_evidence jsonb) returns text
language plpgsql security invoker set search_path='' as $q$
begin
 if p_evidence is null or jsonb_typeof(p_evidence)<>'object' or octet_length(p_evidence::text)>12000
   or 0<>(select count(*) from jsonb_object_keys(p_evidence) k(key) where k.key not in ('verified','terms_checked','website','email','contact_url','identity_url','relevance_url','basis','fit','professional_name','professional_title','resource_title'))
 then return 'hold_evidence'; end if;
 perform 1 from public.outreach_settings where id=1 for share;
 perform 1 from public.outreach_research_candidates where id=p_candidate and status='needs_review' and country='US' for update;
 if not found then return 'not_pending'; end if;
 insert into outreach_research.qualification_jobs(candidate_id,state,evidence,evidence_received_at,result)
 values(p_candidate,'ready',p_evidence,now(),'queued')
 on conflict(candidate_id) do update set state='ready',evidence=excluded.evidence,evidence_received_at=now(),result='queued',updated_at=now();
 -- QUALIFY IMMEDIATELY, in the same transaction as the trusted evidence submission.
 return outreach_research.process_qualification_job(p_candidate);
end $q$;

create function outreach_research.drain_qualification_jobs(p_limit integer default 25) returns table(candidate_id uuid,result text)
language plpgsql security invoker set search_path='' as $q$
declare k uuid;
begin
 -- A later recovery tick can retry jobs whose reserve was full; never wake permission holds.
 for k in select j.candidate_id from outreach_research.qualification_jobs j where j.state in ('ready','waiting_capacity') order by j.updated_at,j.candidate_id limit least(greatest(coalesce(p_limit,25),1),100)
 loop
   candidate_id:=k; result:=outreach_research.process_qualification_job(k); return next;
   if result in ('reserve_full','paused') then exit; end if;
 end loop;
end $q$;
revoke all on function outreach_research.register_qualification_job(),outreach_research.process_qualification_job(uuid),outreach_research.submit_qualification_evidence(uuid,jsonb),outreach_research.drain_qualification_jobs(integer) from public,anon,authenticated,service_role;
grant execute on function outreach_research.register_qualification_job(),outreach_research.process_qualification_job(uuid),outreach_research.submit_qualification_evidence(uuid,jsonb),outreach_research.drain_qualification_jobs(integer) to postgres;
