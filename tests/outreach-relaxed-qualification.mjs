// Structural regression tests for the guarded SQL migration.
// Full behavior was tested in a disposable PostgreSQL 17 instance with synthetic rows.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
const sql=readFileSync(new URL("../supabase/migrations/20270101090000_outreach_relaxed_verified_qualification.sql",import.meta.url),"utf8");
test("official-site competitor exception requires exact and current trusted intake",()=>{
  assert.match(sql,/md5\(pg_get_functiondef\(to_regprocedure/);
  for(const check of ["qi.status='queued'","qi.evidence=e","qi.queued_at between","qi.prospect->'checked'='true'::jsonb","qi.prospect->>'website'=site","qi.prospect->>'source'=i","qi.prospect->>'evidence'=r","cd.status=qi.expected_status","cd.checked_at is not distinct from qi.expected_checked_at","hold_permission","hold_stale_evidence","hold_source_mismatch","hold_duplicate_or_blocked","hold_template"])assert.ok(sql.includes(check),check);
  assert.doesNotMatch(sql,/and i=u and r=u/);
});
test("professional contact need not match website domain but safety checks remain",()=>{
  assert.match(sql,/outreach_research\.business_mailbox_valid\(address\)/);
  assert.doesNotMatch(sql,/split_part\(address,'@',2\) = domain_name/);
  assert.match(sql,/lower\(professional_title\) !~ /);
  assert.match(sql,/public\.outreach_check_recipient_conflicts\(d,a\)/);
  assert.match(sql,/lower\(trim\(x\.email_address\)\)=a/);
  assert.match(sql,/lower\(trim\(x\.from_email\)\)=a/);
  assert.match(sql,/lower\(trim\(x\.to_email\)\)=a/);
  assert.match(sql,/qi\.evidence=e/);
  assert.doesNotMatch(sql,/UPDATE public\.outreach_settings/i);
});
test("generic templates need no resource title; title placeholders still require one",()=>{
  assert.match(sql,/resource_title is null and exists\(select 1 from public\.outreach_templates/);
  assert.match(sql,/resource_title is not null and \(length\(trim\(resource_title\)\) not between 3 and 180/);
  assert.match(sql,/hold_resource_title/);
});
