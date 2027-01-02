do $test$
declare
  ident uuid:=gen_random_uuid(); d text:='rollback-fixture-'||replace(ident::text,'-','')||'.invalid';
  name text:='Rollback Fixture Funeral Home '||ident::text; root text:='https://'||d||'/'; email text:='info@'||d;
  p jsonb; e jsonb; before_reserve int; handled int; actual text;
begin
 begin
  perform 1 from public.outreach_settings where id=1 for update;
  if exists(select 1 from public.outreach_verified_intake where status='queued') then raise exception 'Test deferred: live intake outstanding'; end if;
  before_reserve:=outreach_research.reserve_count();
  p:=jsonb_build_object('name',name,'category','funeral_home','state','PA','city','Fixture City','website',root,'source',root,'evidence',root,'fit','Synthetic rollback-only funeral home qualification fixture','basis','Synthetic rollback-only permission and contact fixture','checked',true);
  e:=jsonb_build_object('verified',true,'terms_checked',true,'website',root,'email',email,'contact_url',root,'identity_url',root,'relevance_url',root,'fit',p->>'fit','basis',p->>'basis');
  insert into public.outreach_competitor_domains(domain,website_url,everloved_backlinks,forevermissed_backlinks,source_label,status)
   values(d,root,1,1,'Rollback-only test fixture','pending');
  insert into public.outreach_verified_intake(id,domain,expected_status,expected_checked_at,prospect,evidence)
   values(ident,d,'pending',null,p,e);
  handled:=outreach_research.drain_verified_intake(1);
  select outcome into actual from public.outreach_verified_intake where id=ident;
  if handled<>1 or actual is distinct from 'auto_approved' then raise exception 'Intake handoff test failed: %',actual;end if;
  if not exists(select 1 from public.outreach_organizations where website_domain=d and review_state='approved' and automatic_approval_at is not null) then raise exception 'No approved letter';end if;
  if outreach_research.reserve_count()<>before_reserve+1 then raise exception 'Reserve did not increment';end if;
  if not exists(select 1 from public.outreach_competitor_domains where domain=d and status='qualified') then raise exception 'Domain not marked qualified';end if;
  raise sqlstate 'ZX001' using message='Rollback synthetic fixture';
 exception when sqlstate 'ZX001' then null;
 end;
end $test$;
select 'PASS: verified intake -> automatic approval -> reserve +1 -> domain qualified; all test data rolled back' as test,outreach_research.reserve_count() as actual_reserve;