-- Accept verified organization-published business addresses without requiring the
-- recipient's mailbox domain to match the organization's website. For a current
-- verified competitor intake, the official site can establish identity and fit;
-- an unrelated external identity page or redundant backlink check is not required.
-- Retain source permission, US identity, freshness, suppressions, duplicates,
-- template checks and auto-approval. Never change sending or provider settings.
DO $guard$
DECLARE expected record;
BEGIN
 FOR expected IN SELECT * FROM (VALUES
 ('outreach_research.professional_contact_valid(text,text,text,text)','6a573826a165fa5aa7c2abcda92a35bc'),
 ('outreach_research.process_qualification_job(uuid)','cab107c7575b2627ac4c06bea3333021'),
 ('outreach_research.prepare_draft(uuid,text,text,text,text)','dbc53585c1f257c2fda29ff82f2e8299'),
 ('outreach_research.prepare_professional_draft(uuid,text,text,text,text,text,text)','420da83d87ab949e12fbcafb36a37830')
 ) AS guards(signature,expected_hash)
 LOOP
  IF md5(pg_get_functiondef(to_regprocedure(expected.signature))) IS DISTINCT FROM expected.expected_hash THEN
   RAISE EXCEPTION 'Unexpected existing definition: %',expected.signature;
  END IF;
 END LOOP;
END $guard$;

CREATE OR REPLACE FUNCTION outreach_research.professional_contact_valid(domain_name text, address text, professional_name text, professional_title text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select coalesce(
 length(trim(professional_name)) between 2 and 120 and professional_name !~ '[[:cntrl:]<>@\[\]]'
 and length(trim(professional_title)) between 3 and 120 and professional_title !~ '[[:cntrl:]<>@\[\]]'
 and lower(professional_title) !~ '(clinical|medical|nurs|patient|crisis|counsel|therap|physician|doctor|chaplain|billing)'
 and lower(professional_title) ~ '(website|webmaster|web site|digital|resource|marketing|communications|community relations|community outreach|partnership|public relations|outreach|executive director|chief executive|president|owner|founder|funeral director|administrator|librarian|genealog)'
 and domain_name ~ '^[a-z0-9.-]+[.][a-z]{2,}$'
 -- The caller must verify publication of this exact address on the official site.
 and outreach_research.business_mailbox_valid(address)
 ,false)
$function$;

CREATE OR REPLACE FUNCTION outreach_research.process_qualification_job(p_candidate uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
 if outreach_research.has_permission_hold(c.research_error,c.qualification_result) then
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
     or i is null or i !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
     or (outreach_research.domain_of(i) is not distinct from d and not (
       c.source_key='weekly_national'
       -- The exact current verified competitor intake is sufficient; identity,
       -- relevance and contact may be on distinct official pages.
       and exists(select 1 from public.outreach_competitor_domains cd
         join public.outreach_verified_intake qi on qi.domain=cd.domain
         where cd.domain=d and (cd.everloved_backlinks>0 or cd.forevermissed_backlinks>0)
           and cd.status=qi.expected_status and cd.checked_at is not distinct from qi.expected_checked_at
           and qi.status='queued' and qi.evidence=e
           and qi.queued_at between now()-interval '7 days' and now()
           and qi.prospect->'checked'='true'::jsonb
           and qi.prospect->>'website'=site
           and qi.prospect->>'source'=i and qi.prospect->>'evidence'=r
           and qi.prospect->>'name'=c.organization_name
           and qi.prospect->>'category'=c.organization_type
           and qi.prospect->>'state'=c.state)
     ))
     or r is null or r !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$' or outreach_research.domain_of(r) is distinct from d
     or u is null or u !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$' or outreach_research.domain_of(u) is distinct from d
     or coalesce(length(trim(v)),0) not between 20 and 400 or v ~ '[[:cntrl:]@]'
     or coalesce(length(trim(f)),0) not between 20 and 400 or f ~ '[[:cntrl:]@]'
     or a is null or a<>lower(trim(a))
     or (n is null)<>(t is null)
     or (n is null and not outreach_research.business_mailbox_valid(a))
     or (n is not null and not outreach_research.professional_contact_valid(d,a,n,t))
   then outcome:='hold_evidence';
   elsif c.source_key='weekly_national' and (outreach_research.domain_of(c.website_url) is distinct from d or c.source_provenance->0->>'source' is distinct from i or c.source_provenance->0->>'evidence' is distinct from r) then outcome:='hold_source_mismatch';
   elsif coalesce((public.outreach_check_recipient_conflicts(d,a)->>'blocked')::boolean,true)
     or exists(select 1 from public.outreach_organizations o where lower(trim(o.organization_name))=lower(trim(c.organization_name)))
     or exists(select 1 from public.outreach_research_candidates x where x.id<>c.id and x.status<>'rejected' and (outreach_research.domain_of(x.website_url)=d or lower(trim(x.organization_name))=lower(trim(c.organization_name))))
     -- Shared email providers are not organization identities. Preserve exact
     -- mailbox, website-domain, linked-organization and non-shared-domain holds.
     or exists(select 1 from public.outreach_suppressions x where lower(trim(x.email_address))=a or lower(split_part(trim(x.email_address),'@',2)) in (d,case when split_part(a,'@',2) not in ('gmail.com','googlemail.com','yahoo.com','ymail.com','outlook.com','hotmail.com','live.com','msn.com','aol.com','icloud.com','me.com','mac.com','proton.me','protonmail.com','comcast.net','verizon.net','att.net','sbcglobal.net') then split_part(a,'@',2) else d end))
     or exists(select 1 from public.outreach_backlinks x where outreach_research.domain_of(x.source_url)=d)
     or exists(select 1 from public.outreach_correspondence x where lower(trim(x.from_email))=a or lower(trim(x.to_email))=a or lower(split_part(trim(x.from_email),'@',2)) in (d,case when split_part(a,'@',2) not in ('gmail.com','googlemail.com','yahoo.com','ymail.com','outlook.com','hotmail.com','live.com','msn.com','aol.com','icloud.com','me.com','mac.com','proton.me','protonmail.com','comcast.net','verizon.net','att.net','sbcglobal.net') then split_part(a,'@',2) else d end) or lower(split_part(trim(x.to_email),'@',2)) in (d,case when split_part(a,'@',2) not in ('gmail.com','googlemail.com','yahoo.com','ymail.com','outlook.com','hotmail.com','live.com','msn.com','aol.com','icloud.com','me.com','mac.com','proton.me','protonmail.com','comcast.net','verizon.net','att.net','sbcglobal.net') then split_part(a,'@',2) else d end))
   then outcome:='hold_duplicate_or_blocked';
   elsif exists(select 1 from (values ('initial'),('followup')) k(kind) where 1<>(select count(*) from public.outreach_templates x where x.organization_type=c.organization_type and x.email_type=k.kind and x.active and x.approved_at is not null)) then outcome:='hold_template';
   else
     -- The existing private routines retain the auto-approval and validation gates.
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
end $function$;

CREATE OR REPLACE FUNCTION outreach_research.prepare_draft(candidate uuid, address text, source_url text, evidence text, resource_title text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 c public.outreach_research_candidates%rowtype;
 t public.outreach_templates%rowtype;
 automatic boolean; domain_name text; subj text; msg text; kind text; stamp timestamptz:=now(); resource_url text;
begin
 select auto_approve into automatic from public.outreach_settings where id=1 for share;
 if not found then return 'paused'; end if;
 select * into c from public.outreach_research_candidates where id=candidate and source_key='weekly_national' and status='needs_review'
 and source_release ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 and source_release <= (date_trunc('week',stamp at time zone 'America/New_York')::date+49)::text for update;
 if not found then return 'not_pending'; end if;
 if outreach_research.has_permission_hold(c.research_error,c.qualification_result) then return 'hold_permission'; end if;
 if c.organization_type<>'memorial_resource' then
  return outreach_research.prepare_draft(candidate,address,source_url,evidence);
 end if;
 domain_name:=regexp_replace(lower(split_part(c.website_url,'/',3)),'^www\.','');
 resource_url:=c.source_provenance->0->>'evidence';
 -- Current generic templates do not claim a specific resource page. Require a
  -- title only when an approved template actually references one.
  if (resource_title is null and exists(select 1 from public.outreach_templates q where q.organization_type=c.organization_type and q.active and q.approved_at is not null and (strpos(q.subject_template,'[Verified Resource Page or Article Title]')>0 or strpos(q.body_template,'[Verified Resource Page or Article Title]')>0)))
  or (resource_title is not null and (length(trim(resource_title)) not between 3 and 180 or resource_title ~ '[[:cntrl:]<>@]' or strpos(resource_title,'[')>0 or strpos(resource_title,']')>0)) or coalesce(resource_url,'') !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$' or regexp_replace(lower(split_part(resource_url,'/',3)),'^www\.','') is distinct from domain_name then return 'hold_resource_title'; end if;
 if domain_name is null or domain_name !~ '^[a-z0-9.-]+\.[a-z]{2,}$' or source_url is null or source_url !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
 or regexp_replace(lower(split_part(source_url,'/',3)),'^www\.','')<>domain_name
 or not outreach_research.business_mailbox_valid(address)
 or coalesce(length(trim(evidence)),0) not between 20 and 400 or evidence ~ '[[:cntrl:]@]' or c.organization_name ~ '[[:cntrl:]\[\]]'
 or nullif(trim(c.source_provenance->0->>'fit'),'') is null then return 'hold_evidence'; end if;
 perform pg_advisory_xact_lock(hashtext('outreach_research.prepare_draft'));
 if exists(select from public.outreach_organizations where lower(trim(contact_email))=address or lower(website_domain)=domain_name or lower(trim(organization_name))=lower(trim(c.organization_name)))
 or exists(select from public.outreach_suppressions where lower(trim(email_address))=address) then return 'hold_duplicate_or_blocked'; end if;
 foreach kind in array array['followup','initial'] loop
 select * into strict t from public.outreach_templates where organization_type=c.organization_type and email_type=kind and active and approved_at is not null;
 subj:=trim(replace(replace(replace(replace(t.subject_template,'[Organization Name]',c.organization_name),'[Contact Name]','Team'),'**',''),'[Verified Resource Page or Article Title]',coalesce(trim(resource_title),'')));
 msg:=trim(replace(replace(replace(replace(t.body_template,'[Organization Name]',c.organization_name),'[Contact Name]','Team'),'**',''),'[Verified Resource Page or Article Title]',coalesce(trim(resource_title),'')));
 if subj='' or msg='' or subj ~ '[[:cntrl:]]' or (subj||msg) ~ '[\[\]]' then return 'hold_template'; end if;
 end loop;
 insert into public.outreach_organizations(organization_name,organization_type,website_url,website_domain,state,city,contact_name,contact_email,contact_source_url,contact_verified_at,draft_subject,draft_body,status,relevance_reason,review_state,reviewed_at,automatic_approval_at,resource_page_url)
 values(c.organization_name,c.organization_type,c.website_url,domain_name,c.state,c.city,'Team',address,source_url,stamp,subj,msg,'needs_review',c.source_provenance->0->>'fit',
 case when automatic then 'approved' else 'draft' end,case when automatic then stamp end,case when automatic then stamp end,resource_url);
 update public.outreach_research_candidates set status='processed',updated_at=stamp,source_provenance=source_provenance||jsonb_build_array(jsonb_build_object('method','automated public role check','url',source_url,'basis',evidence,'checked_at',stamp,'resource_title',trim(resource_title),'resource_url',resource_url)) where id=candidate;
 return case when automatic then 'auto_approved' else 'draft' end;
exception when no_data_found or too_many_rows then return 'hold_template'; when unique_violation then return 'hold_duplicate_or_blocked';
end $function$;

CREATE OR REPLACE FUNCTION outreach_research.prepare_professional_draft(candidate uuid, address text, source_url text, evidence text, professional_name text, professional_title text, resource_title text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 c public.outreach_research_candidates%rowtype;
 t public.outreach_templates%rowtype;
 automatic boolean; domain_name text; subj text; msg text; kind text; stamp timestamptz:=now(); resource_url text;
begin
 select auto_approve into automatic from public.outreach_settings where id=1 for share;
 if not found then return 'paused'; end if;
 select * into c from public.outreach_research_candidates where id=candidate and source_key='weekly_national' and status='needs_review'
 and source_release ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 and source_release <= (date_trunc('week',stamp at time zone 'America/New_York')::date+49)::text for update;
 if not found then return 'not_pending'; end if;
 if c.country is distinct from 'US' then return 'hold_identity'; end if;
 if outreach_research.has_permission_hold(c.research_error,c.qualification_result) then return 'hold_permission'; end if;
 domain_name:=regexp_replace(lower(split_part(c.website_url,'/',3)),'^www\.','');
 if c.organization_type='memorial_resource' then
 resource_url:=c.source_provenance->0->>'evidence';
 -- Current generic templates do not claim a specific resource page. Require a
  -- title only when an approved template actually references one.
  if (resource_title is null and exists(select 1 from public.outreach_templates q where q.organization_type=c.organization_type and q.active and q.approved_at is not null and (strpos(q.subject_template,'[Verified Resource Page or Article Title]')>0 or strpos(q.body_template,'[Verified Resource Page or Article Title]')>0)))
  or (resource_title is not null and (length(trim(resource_title)) not between 3 and 180 or resource_title ~ '[[:cntrl:]<>@]' or strpos(resource_title,'[')>0 or strpos(resource_title,']')>0)) or coalesce(resource_url,'') !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$' or regexp_replace(lower(split_part(resource_url,'/',3)),'^www\.','') is distinct from domain_name then return 'hold_resource_title'; end if;
 end if;
 if domain_name is null or domain_name !~ '^[a-z0-9.-]+\.[a-z]{2,}$' or source_url is null or source_url !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
 or regexp_replace(lower(split_part(source_url,'/',3)),'^www\.','')<>domain_name
 or not outreach_research.professional_contact_valid(domain_name,address,professional_name,professional_title)
 or coalesce(length(trim(evidence)),0) not between 20 and 400 or evidence ~ '[[:cntrl:]@]' or c.organization_name ~ '[[:cntrl:]\[\]]'
 or nullif(trim(c.source_provenance->0->>'fit'),'') is null then return 'hold_evidence'; end if;
 perform pg_advisory_xact_lock(hashtext('outreach_research.prepare_draft'));
 if exists(select from public.outreach_organizations where lower(trim(contact_email))=address or lower(website_domain)=domain_name or lower(trim(organization_name))=lower(trim(c.organization_name)))
 or exists(select from public.outreach_suppressions where lower(trim(email_address))=address or lower(split_part(trim(email_address),'@',2))=domain_name)
 or coalesce((public.outreach_check_recipient_conflicts(domain_name,address)->>'blocked')::boolean,true)
 or exists(select 1 from public.outreach_research_candidates other where other.id<>c.id and other.status<>'rejected' and (outreach_research.domain_of(other.website_url)=domain_name or lower(trim(other.organization_name))=lower(trim(c.organization_name))))
 or exists(select 1 from public.outreach_backlinks b where outreach_research.domain_of(b.source_url)=domain_name)
 or exists(select 1 from public.outreach_correspondence m where m.direction='outgoing' and lower(split_part(trim(m.to_email),'@',2))=domain_name)
 then return 'hold_duplicate_or_blocked'; end if;
 foreach kind in array array['followup','initial'] loop
 select * into strict t from public.outreach_templates where organization_type=c.organization_type and email_type=kind and active and approved_at is not null;
 subj:=trim(replace(replace(replace(replace(t.subject_template,'[Organization Name]',c.organization_name),'[Contact Name]',trim(professional_name)),'**',''),'[Verified Resource Page or Article Title]',coalesce(trim(resource_title),'')));
 msg:=trim(replace(replace(replace(replace(t.body_template,'[Organization Name]',c.organization_name),'[Contact Name]',trim(professional_name)),'**',''),'[Verified Resource Page or Article Title]',coalesce(trim(resource_title),'')));
 if subj='' or msg='' or subj ~ '[[:cntrl:]]' or (subj||msg) ~ '[\[\]]' then return 'hold_template'; end if;
 end loop;
 insert into public.outreach_organizations(organization_name,organization_type,website_url,website_domain,state,city,contact_name,contact_title,contact_email,contact_source_url,contact_verified_at,draft_subject,draft_body,status,relevance_reason,review_state,reviewed_at,automatic_approval_at,resource_page_url)
 values(c.organization_name,c.organization_type,c.website_url,domain_name,c.state,c.city,trim(professional_name),trim(professional_title),address,source_url,stamp,subj,msg,'needs_review',c.source_provenance->0->>'fit',
 case when automatic then 'approved' else 'draft' end,case when automatic then stamp end,case when automatic then stamp end,resource_url);
 update public.outreach_research_candidates set status='processed',updated_at=stamp,last_researched_at=stamp,qualification_assessed_at=stamp,source_provenance=source_provenance||jsonb_build_array(jsonb_build_object('method','automated public professional check','contact_name',trim(professional_name),'contact_title',trim(professional_title),'url',source_url,'basis',evidence,'checked_at',stamp,'resource_title',trim(resource_title),'resource_url',resource_url)) where id=candidate;
 return case when automatic then 'auto_approved' else 'draft' end;
exception when no_data_found or too_many_rows then return 'hold_template'; when unique_violation then return 'hold_duplicate_or_blocked';
end $function$;

