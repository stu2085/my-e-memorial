-- Draft decisions never enqueue mail. Existing organizations start unapproved.
alter table public.outreach_organizations
  add column draft_subject text,
  add column draft_body text,
  add column review_state text not null default 'draft'
    check (review_state in ('draft','approved','rejected')),
  add column review_version uuid not null default gen_random_uuid(),
  add column reviewed_by uuid,
  add column reviewed_at timestamptz;
alter table public.outreach_correspondence add column delivery_state text
  check (delivery_state in ('queued','delivered','failed','bounced'));

create function public.outreach_review_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.review_version := gen_random_uuid();
  new.updated_at := now();
  if (new.contact_email,new.contact_name,new.contact_source_url,new.organization_name,
      new.website_url,new.draft_subject,new.draft_body,new.organization_type)
     is distinct from
     (old.contact_email,old.contact_name,old.contact_source_url,old.organization_name,
      old.website_url,old.draft_subject,old.draft_body,old.organization_type) then
    new.review_state := 'draft';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end $$;
create trigger outreach_change_review before update on public.outreach_organizations
for each row execute function public.outreach_review_version();

create function public.outreach_admin_change(op text, p jsonb, actor uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  item jsonb;
  org public.outreach_organizations%rowtype;
  email text := lower(btrim(p->>'email'));
  stamp timestamptz := now();
  verified timestamptz;
begin
  if actor is null then raise exception 'Administrator required'; end if;
  -- Serialize review, promotion and suppression decisions.
  perform 1 from public.outreach_settings where id=1 for update;
  if not found then raise exception 'No settings'; end if;
  if op='suppress' then
    insert into public.outreach_suppressions(email_address,organization_id,reason)
      values(email,(select id from public.outreach_organizations where lower(btrim(contact_email))=email),p->>'reason')
      on conflict do nothing;
    update public.outreach_organizations set status='suppressed', review_state='rejected',
      followup_due_at=null,reviewed_at=stamp,reviewed_by=actor where lower(btrim(contact_email))=email;
    update public.outreach_correspondence set status='cancelled', updated_at=stamp
      where direction='outgoing' and status='pending' and lower(btrim(to_email))=email;
  elsif op='logSent' then
    select * into org from public.outreach_organizations where id=(p->>'id')::uuid
      and review_version=(p->>'version')::uuid and review_state='approved' and status='needs_review'
      and contact_verified_at is not null for update;
    if not found or exists(select 1 from public.outreach_suppressions where organization_id=org.id
        or lower(btrim(email_address))=lower(btrim(org.contact_email)))
      or exists(select 1 from public.outreach_correspondence where organization_id=org.id)
      then raise exception 'Not eligible'; end if;
    insert into public.outreach_correspondence(organization_id,direction,email_type,from_email,to_email,
      subject,body,status,sent_at,delivery_state)
    values(org.id,'outgoing','initial','info@outreach.myememorial.com',org.contact_email,
      org.draft_subject,org.draft_body,'accepted',(p->>'sent')::timestamptz,p->>'status');
    update public.outreach_organizations set status='contacted' where id=org.id;
  elsif op='save' then
    if exists(select 1 from public.outreach_suppressions where lower(btrim(email_address))=email
      or organization_id=(p->>'id')::uuid) then raise exception 'Suppressed'; end if;
    if (p->>'verified')::boolean then verified:=stamp; end if;
    if p->>'id' is null then
      if p->>'candidate' is not null then
        update public.outreach_research_candidates set status='processed',updated_at=stamp
        where id=(p->>'candidate')::uuid and status in ('pending','needs_review');
        if not found then raise exception 'Stale'; end if;
      end if;
      insert into public.outreach_organizations(organization_name,organization_type,website_url,
        website_domain,state,city,contact_name,contact_email,contact_source_url,contact_verified_at,
        draft_subject,draft_body,status,relevance_reason)
      values(p->>'name',p->>'category',p->>'website',p->>'domain',p->>'state',p->>'city',
        p->>'contact',email,p->>'source',verified,p->>'subject',p->>'body','needs_review',p->>'reason');
    else
      update public.outreach_organizations set organization_name=p->>'name', organization_type=p->>'category',
        website_url=p->>'website',website_domain=p->>'domain',state=p->>'state',city=p->>'city',
        contact_name=p->>'contact',contact_email=email,contact_source_url=p->>'source',
        contact_verified_at=verified,draft_subject=p->>'subject',draft_body=p->>'body',
        relevance_reason=p->>'reason',review_state='draft',reviewed_at=null,reviewed_by=null,status='needs_review'
      where id=(p->>'id')::uuid and review_version=(p->>'version')::uuid
        and status in ('needs_review','candidate','eligible','declined')
        and not exists(select 1 from public.outreach_correspondence c where c.organization_id=(p->>'id')::uuid);
      if not found then raise exception 'Stale'; end if;
    end if;
  elsif op in ('approve','reject','rejectCandidates') then
    for item in select value from jsonb_array_elements(p->'items') loop
      if op='rejectCandidates' then
        update public.outreach_research_candidates set status='rejected',updated_at=stamp
          where id=(item->>'id')::uuid and status in ('pending','needs_review');
        if not found then raise exception 'Stale'; end if;
        continue;
      end if;
      select * into org from public.outreach_organizations where id=(item->>'id')::uuid
        and review_version=(item->>'version')::uuid and status in ('needs_review','candidate','eligible','declined') for update;
      if not found or exists(select 1 from public.outreach_correspondence where organization_id=org.id)
        then raise exception 'Stale'; end if;
      if op='approve' and (org.contact_verified_at is null or org.contact_email is null
        or org.contact_source_url is null or nullif(trim(org.draft_subject),'') is null
        or nullif(trim(org.draft_body),'') is null or org.review_state<>'draft'
        or (org.draft_body||org.draft_subject) ~ '\[[^]]+\]'
        or exists(select 1 from public.outreach_suppressions where organization_id=org.id
            or lower(btrim(email_address))=lower(btrim(org.contact_email))))
        then raise exception 'Not eligible'; end if;
      update public.outreach_organizations set review_state=case when op='approve' then 'approved' else 'rejected' end,
        reviewed_at=stamp,reviewed_by=actor,status='needs_review' where id=org.id;
    end loop;
  else raise exception 'Invalid action';
  end if;
end $$;
revoke all on function public.outreach_admin_change(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.outreach_admin_change(text,jsonb,uuid) to service_role;
