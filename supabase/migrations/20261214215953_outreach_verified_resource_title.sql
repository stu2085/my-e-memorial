create function outreach_research.prepare_draft(candidate uuid, address text, source_url text, evidence text, resource_title text)
returns text language plpgsql security invoker set search_path='' as $function$
declare
 c public.outreach_research_candidates%rowtype;
 t public.outreach_templates%rowtype;
 automatic boolean; domain_name text; subj text; msg text; kind text; stamp timestamptz:=now(); resource_url text;
begin
 select auto_approve into automatic from public.outreach_settings where id=1 for share;
 if not found then return 'paused'; end if;
 select * into c from public.outreach_research_candidates where id=candidate and source_key='weekly_national' and status='needs_review'
 and source_release in (date_trunc('week',stamp at time zone 'America/New_York')::date::text,(date_trunc('week',stamp at time zone 'America/New_York')::date+7)::text) for update;
 if not found then return 'not_pending'; end if;
 if c.organization_type<>'memorial_resource' then
  return outreach_research.prepare_draft(candidate,address,source_url,evidence);
 end if;
 domain_name:=regexp_replace(lower(split_part(c.website_url,'/',3)),'^www\.','');
 resource_url:=c.source_provenance->0->>'evidence';
 if resource_title is null or length(trim(resource_title)) not between 3 and 180 or resource_title ~ '[[:cntrl:]<>@]' or strpos(resource_title,'[')>0 or strpos(resource_title,']')>0 or coalesce(resource_url,'') !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$' or regexp_replace(lower(split_part(resource_url,'/',3)),'^www\.','') is distinct from domain_name then return 'hold_resource_title'; end if;
 if domain_name is null or domain_name !~ '^[a-z0-9.-]+\.[a-z]{2,}$' or source_url is null or source_url !~ '^https://[A-Za-z0-9.-]+/[^[:space:]@]*$'
 or regexp_replace(lower(split_part(source_url,'/',3)),'^www\.','')<>domain_name
 or address is null or address !~ '^(info|office|admin|administration|marketing|communications|communityrelations|partnerships|outreach|publicrelations|media|contact|hello|general|business)@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$'
 or coalesce(length(trim(evidence)),0) not between 20 and 400 or evidence ~ '[[:cntrl:]@]' or c.organization_name ~ '[[:cntrl:]\[\]]'
 or nullif(trim(c.source_provenance->0->>'fit'),'') is null then return 'hold_evidence'; end if;
 perform pg_advisory_xact_lock(hashtext('outreach_research.prepare_draft'));
 if exists(select from public.outreach_organizations where lower(trim(contact_email))=address or lower(website_domain)=domain_name or lower(trim(organization_name))=lower(trim(c.organization_name)))
 or exists(select from public.outreach_suppressions where lower(trim(email_address))=address) then return 'hold_duplicate_or_blocked'; end if;
 foreach kind in array array['followup','initial'] loop
 select * into strict t from public.outreach_templates where organization_type=c.organization_type and email_type=kind and approved_at is not null;
 subj:=trim(replace(replace(replace(replace(t.subject_template,'[Organization Name]',c.organization_name),'[Contact Name]','Team'),'**',''),'[Verified Resource Page or Article Title]',trim(resource_title)));
 msg:=trim(replace(replace(replace(replace(t.body_template,'[Organization Name]',c.organization_name),'[Contact Name]','Team'),'**',''),'[Verified Resource Page or Article Title]',trim(resource_title)));
 if subj='' or msg='' or subj ~ '[[:cntrl:]]' or (subj||msg) ~ '[\[\]]' then return 'hold_template'; end if;
 end loop;
 insert into public.outreach_organizations(organization_name,organization_type,website_url,website_domain,state,city,contact_name,contact_email,contact_source_url,contact_verified_at,draft_subject,draft_body,status,relevance_reason,review_state,reviewed_at,automatic_approval_at,resource_page_url)
 values(c.organization_name,c.organization_type,c.website_url,domain_name,c.state,c.city,'Team',address,source_url,stamp,subj,msg,'needs_review',c.source_provenance->0->>'fit',
 case when automatic then 'approved' else 'draft' end,case when automatic then stamp end,case when automatic then stamp end,resource_url);
 update public.outreach_research_candidates set status='processed',updated_at=stamp,source_provenance=source_provenance||jsonb_build_array(jsonb_build_object('method','automated public role check','url',source_url,'basis',evidence,'checked_at',stamp,'resource_title',trim(resource_title),'resource_url',resource_url)) where id=candidate;
 return case when automatic then 'auto_approved' else 'draft' end;
exception when no_data_found or too_many_rows then return 'hold_template'; when unique_violation then return 'hold_duplicate_or_blocked';
end $function$;
revoke all on function outreach_research.prepare_draft(uuid,text,text,text,text) from public,anon,authenticated,service_role;
