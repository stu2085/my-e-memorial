begin;

alter table public.memorials
add column moderation_removed_at timestamptz;

alter table public.memorials
add constraint memorial_moderation_publish_lock
check (
    moderation_removed_at is null
    or is_published is not true
);

create function public.protect_memorial_moderation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if TG_OP = 'INSERT' then
        if NEW.moderation_removed_at is not null then
            raise exception 'Invalid moderation status.';
        end if;
    else
        if OLD.moderation_removed_at is not null
           and NEW.moderation_removed_at
               is distinct from OLD.moderation_removed_at then
            raise exception 'Administrative moderation cannot be reversed.';
        end if;

        if NEW.moderation_removed_at
           is distinct from OLD.moderation_removed_at
           and current_user not in
               ('postgres', 'service_role', 'supabase_admin') then
            raise exception 'Administrator access required.';
        end if;
    end if;

    return NEW;
end;
$$;

create trigger protect_memorial_moderation
before insert or update on public.memorials
for each row
execute function public.protect_memorial_moderation();

commit;
