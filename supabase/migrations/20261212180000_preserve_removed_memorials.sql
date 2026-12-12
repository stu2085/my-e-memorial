begin;

create or replace function public.protect_memorial_moderation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if TG_OP = 'DELETE' then
        if OLD.moderation_removed_at is not null then
            raise exception 'Removed memorial records are preserved.';
        end if;
        return OLD;
    end if;

    if TG_OP = 'INSERT' then
        if NEW.moderation_removed_at is not null then
            raise exception 'Invalid moderation status.';
        end if;
    else
        if OLD.moderation_removed_at is not null then
            raise exception 'Removed memorial records cannot be modified.';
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

create trigger protect_removed_memorial_delete
before delete on public.memorials
for each row
execute function public.protect_memorial_moderation();

commit;
