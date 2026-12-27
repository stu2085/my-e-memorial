DO $patch$
DECLARE r record; old_clause text; new_clause text; d text; patched integer:=0;
BEGIN
FOR r IN SELECT p.proname,pg_get_functiondef(p.oid) AS definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='outreach_research' AND p.proname IN ('reserve_count','prepare_draft')
LOOP
IF r.proname='reserve_count' THEN old_clause:='t.email_type=''initial'' and t.approved_at is not null'; new_clause:='t.email_type=''initial'' and t.active and t.approved_at is not null';
ELSE old_clause:='email_type=kind and approved_at is not null'; new_clause:='email_type=kind and active and approved_at is not null'; END IF;
d:=replace(r.definition,old_clause,new_clause);
IF length(r.definition)-length(replace(r.definition,old_clause,''))<>length(old_clause) THEN RAISE EXCEPTION 'Unexpected function definition: %',r.proname; END IF;
EXECUTE d; patched:=patched+1;
END LOOP;
IF patched<>3 THEN RAISE EXCEPTION 'Unexpected function count'; END IF;
END $patch$;
