do $migration$
declare
  definition text;
begin
  select pg_get_functiondef(
    'public.outreach_dispatch(uuid)'::regprocedure
  ) into definition;

  if position('/1800' in definition) = 0 then
    raise exception 'Expected dispatch interval not found';
  end if;

  definition := replace(definition, '/1800', '/1200');
  definition := replace(
    definition,
    'least(5,s.daily_new_limit)',
    'least(10,s.daily_new_limit)'
  );

  if position('least(10,s.daily_new_limit)' in definition) = 0 then
    raise exception 'Expected daily limit not found';
  end if;

  execute definition;
end
$migration$;

update public.outreach_settings
set unsubscribe_footer = E'This is a promotional communication from MyEMemorial.\n\nIf you prefer not to receive further emails from us, simply reply with "Unsubscribe."'
where id = 1;
