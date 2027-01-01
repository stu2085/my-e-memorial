-- Manually verified, new prospect only. Reuse the existing audited admin
-- save/approve operations in a single transaction. No sending or outreach history changes.
create or replace function public.outreach_add_verified_manual_prospect(p jsonb, actor uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  o public.outreach_organizations%rowtype;
  t public.outreach_templates%rowtype;
  kind text;
  subj text;
  msg text;
  initial_subject text;
  initial_body text;
  domain_name text := lower(regexp_replace(split_part(p->>'website','/',3),'^www[.]',''));
  source_domain text := lower(regexp_replace(split_part(p->>'source','/',3),'^www[.]',''));
  address text := lower(trim(p->>'email'));
  org_name text := trim(p->>'name');
  category text := p->>'category';
  contact text := coalesce(nullif(trim(p->>'contact'),''),'Team');
  automatic boolean;
begin
  if actor is null or jsonb_typeof(p) is distinct from 'object'
    or p->'verified' is distinct from 'true'::jsonb
    or p->>'id' is not null or p->>'candidate' is not null
    or coalesce(length(org_name),0) not between 3 and 180 or org_name ~ '[[:cntrl:]<>@\[\]]'
    or length(contact)>120 or contact ~ '[[:cntrl:]<>@\[\]]'
    or coalesce(category,'') not in ('funeral_home','hospice','grief_support','genealogy','senior_living','memorial_resource')
    or coalesce(p->>'state','') not in ('AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY')
    or coalesce(length(trim(p->>'city')),0)>120
    or coalesce(p->>'website','') !~ '^https?://[A-Za-z0-9.-]+[.][A-Za-z]{2,}(/[^[:space:]@]*)?$'
    or coalesce(p->>'source','') !~ '^https?://[A-Za-z0-9.-]+[.][A-Za-z]{2,}(/[^[:space:]@]*)?$'
    or (source_domain is distinct from domain_name and source_domain not in ('facebook.com','m.facebook.com'))
    or domain_name in ('myememorial.com','facebook.com','m.facebook.com')
    or coalesce(address,'') !~ '^[a-z0-9][a-z0-9._+%-]{0,63}@[a-z0-9-]+([.][a-z0-9-]+)*[.][a-z]{2,}$'
    or split_part(address,'@',1) like '%..%' or right(split_part(address,'@',1),1)='.'
    or split_part(address,'@',2) ~ '(^|[.])-|-([.]|$)'
    or split_part(address,'@',1) ~ '(patient|clinical|medical|crisis|nursing|billing|therapy|therapist|counsel|physician|doctor|chaplain|emergency|unsubscribe|privacy|postmaster|(^|[._+-])abuse([._+-]|$)|no[._+-]?reply|do[._+-]?not[._+-]?reply)'
    then raise exception 'Not eligible'; end if;
  select auto_approve into automatic from public.outreach_settings where id=1 for update;
  if automatic is distinct from true then raise exception 'Automatic approval disabled'; end if;
  if coalesce((public.outreach_check_recipient_conflicts(domain_name,address)->>'blocked')::boolean,true)
    or exists(select 1 from public.outreach_organizations x where regexp_replace(lower(x.organization_name),'[^a-z0-9]','','g')=regexp_replace(lower(org_name),'[^a-z0-9]','','g'))
    or exists(select 1 from public.outreach_correspondence x where x.direction='outgoing' and split_part(lower(trim(x.to_email)),'@',2)=domain_name)
    or exists(select 1 from public.outreach_suppressions x where split_part(lower(trim(x.email_address)),'@',2)=domain_name)
    or exists(select 1 from public.outreach_backlinks x where lower(regexp_replace(split_part(x.source_url,'/',3),'^www[.]',''))=domain_name and x.status='active')
    or exists(select 1 from public.outreach_competitor_domains x where x.domain=domain_name and coalesce(x.research_note,'') ~* '(no.solicit|do not contact|unsolicited commercial|opt.out)')
    then raise exception 'Existing or excluded'; end if;
  foreach kind in array array['initial','followup'] loop
    select * into strict t from public.outreach_templates
      where organization_type=category and email_type=kind and active and approved_at is not null;
    subj:=trim(replace(replace(replace(t.subject_template,'[Organization Name]',org_name),'[Contact Name]',contact),'**',''));
    msg:=trim(replace(replace(replace(t.body_template,'[Organization Name]',org_name),'[Contact Name]',contact),'**',''));
    if coalesce(subj,'')='' or coalesce(msg,'')='' or subj ~ '[[:cntrl:]]' or (subj||msg) ~ '\[[^]]+\]' then
      raise exception 'Not eligible';
    end if;
    if kind='initial' then initial_subject:=subj; initial_body:=msg; end if;
  end loop;
  perform public.outreach_admin_change('save',p||jsonb_build_object('id',null,'candidate',null,'name',org_name,'domain',domain_name,'email',address,'contact',contact,'subject',initial_subject,'body',initial_body,'reason',coalesce(nullif(trim(p->>'reason'),''),'Manually verified business prospect.')),actor);
  select * into strict o from public.outreach_organizations where website_domain=domain_name and lower(trim(contact_email))=address for update;
  perform public.outreach_admin_change('approve',jsonb_build_object('items',jsonb_build_array(jsonb_build_object('id',o.id,'version',o.review_version))),actor);
  return o.id;
end;
$function$;
revoke all on function public.outreach_add_verified_manual_prospect(jsonb,uuid) from public,anon,authenticated;
grant execute on function public.outreach_add_verified_manual_prospect(jsonb,uuid) to service_role;
