begin;

lock table public.memorials in share row exclusive mode;
create schema if not exists memorial_admin;
revoke all on schema memorial_admin from public, anon, authenticated;
grant usage on schema memorial_admin to service_role, supabase_admin;

create table memorial_admin.removals (
    memorial_id bigint not null,
    removed_at timestamptz not null,
    was_published boolean,
    was_draft boolean,
    reinstated_at timestamptz,
    reinstated_by uuid,
    reason text,
    primary key (memorial_id, removed_at)
);
revoke all on memorial_admin.removals from public, anon, authenticated, service_role;
grant insert on memorial_admin.removals to service_role, supabase_admin;

-- Existing removals have no reliable publication snapshot.
insert into memorial_admin.removals (memorial_id, removed_at, was_published, was_draft)
select id, moderation_removed_at, false, true
from public.memorials where moderation_removed_at is not null;

create or replace function public.protect_memorial_moderation()
returns trigger language plpgsql set search_path = ''
as $$
begin
    if TG_OP = 'DELETE' then
        if OLD.moderation_removed_at is not null then
            raise exception 'Removed memorial records are preserved.';
        end if;
        return OLD;
    elsif TG_OP = 'INSERT' then
        if NEW.moderation_removed_at is not null then
            raise exception 'Invalid moderation status.';
        end if;
    elsif OLD.moderation_removed_at is not null then
        if NEW.moderation_removed_at is not null or current_user <> 'postgres' then
            raise exception 'Removed memorial records cannot be modified.';
        end if;
        -- Only the privileged RPC records a matching restoration in this transaction.
        if not exists (
            select 1 from memorial_admin.removals r
            where r.memorial_id = OLD.id and r.removed_at = OLD.moderation_removed_at
              and r.reinstated_at = transaction_timestamp()
              and r.was_published is not distinct from NEW.is_published
              and r.was_draft is not distinct from NEW.is_draft
        ) then
            raise exception 'Use the administrative reinstatement function.';
        end if;
    elsif NEW.moderation_removed_at is not null then
        if current_user not in ('postgres','service_role','supabase_admin') then
            raise exception 'Administrator access required.';
        end if;
        insert into memorial_admin.removals (memorial_id, removed_at, was_published, was_draft)
        values (OLD.id, NEW.moderation_removed_at, OLD.is_published, OLD.is_draft);
    end if;
    return NEW;
end;
$$;

create function public.reinstate_memorial(
    p_id bigint, p_removed_at timestamptz, p_admin uuid, p_reason text
) returns boolean language plpgsql security definer set search_path = ''
as $$
declare
    snapshot memorial_admin.removals%rowtype;
begin
    if p_admin is null or p_reason is null or length(btrim(p_reason)) not between 1 and 500 then
        raise exception 'Administrator and reason required.';
    end if;
    perform 1 from public.memorials
    where id = p_id and moderation_removed_at = p_removed_at for update;
    if not found then raise exception 'Removal changed.'; end if;

    update memorial_admin.removals
    set reinstated_at = transaction_timestamp(), reinstated_by = p_admin, reason = btrim(p_reason)
    where memorial_id = p_id and removed_at = p_removed_at and reinstated_at is null
    returning * into strict snapshot;

    update public.memorials
    set moderation_removed_at = null, is_published = snapshot.was_published,
        is_draft = snapshot.was_draft, updated_at = now()
    where id = p_id and moderation_removed_at = p_removed_at;
    if not found then raise exception 'Reinstatement failed.'; end if;
    return coalesce(snapshot.was_published, false);
end;
$$;
alter function public.reinstate_memorial(bigint,timestamptz,uuid,text) owner to postgres;
revoke all on function public.reinstate_memorial(bigint,timestamptz,uuid,text) from public, anon, authenticated;
grant execute on function public.reinstate_memorial(bigint,timestamptz,uuid,text) to service_role;
commit;
