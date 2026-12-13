create function memorial_admin.check_signup_email()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if pg_catalog.lower(pg_catalog.btrim(new.email) collate "C") like 'lawrence.lim%' then
    raise exception using errcode = 'P0001', message = 'Registration unavailable for this email address.';
  end if;
  return new;
end;
$$;

revoke all on function memorial_admin.check_signup_email() from public, anon, authenticated;

create trigger check_signup_email
before insert on auth.users
for each row execute function memorial_admin.check_signup_email();
