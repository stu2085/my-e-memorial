alter table public.outreach_backlinks
 add column check_permission text check(check_permission in ('written_permission','terms_explicitly_allow','owned_website')),
 add column permission_until timestamptz,
 add column check_note text,
 add column missing_once boolean not null default false,
 add column last_seen_at timestamptz,
 add column removed_at timestamptz,
 add column check_history jsonb not null default '[]',
 add column check_version uuid not null default gen_random_uuid();
create function public.outreach_backlink_history() returns trigger language plpgsql set search_path='' as $$
begin
 new.check_version:=gen_random_uuid();
 if new.last_checked_at is distinct from old.last_checked_at then
   if new.status='active' and not new.missing_once then
     new.first_verified_at:=coalesce(old.first_verified_at,new.last_checked_at);
     new.last_seen_at:=new.last_checked_at;
   end if;
   if new.status='removed' and old.status<>'removed' then new.removed_at:=new.last_checked_at; end if;
   new.check_history:=jsonb_build_array(jsonb_build_object('at',new.last_checked_at,'status',new.status,'note',new.check_note))||old.check_history;
   if jsonb_array_length(new.check_history)>30 then new.check_history:=new.check_history-30; end if;
 end if;
 return new;
end $$;
revoke all on function public.outreach_backlink_history() from public,anon,authenticated;
create trigger record_backlink_history before update on public.outreach_backlinks for each row execute function public.outreach_backlink_history();
