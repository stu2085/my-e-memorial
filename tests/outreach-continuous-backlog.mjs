// Structural regression checks; execute the migration on a disposable Postgres
// copy for behavior tests before production deployment.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const sql=readFileSync(new URL("../supabase/migrations/20261231180000_outreach_continuous_verified_backlog.sql",import.meta.url),"utf8");
const body=name=>sql.split("CREATE OR REPLACE FUNCTION outreach_research."+name+"(").slice(1).map(x=>x.split("$function$;")[0]);
test("only trusted verified backlog skips acquisition ceilings",()=>{
  const [s]=body("import_batch");
  for(const check of ["qi.status='queued'","qi.prospect=p","qi.queued_at between","cd.status=qi.expected_status","cd.checked_at is not distinct from qi.expected_checked_at","qi.evidence->'verified'='true'::jsonb","qi.evidence->'terms_checked'='true'::jsonb","has_permission_hold","hold","existing_or_excluded","not verified_backlog and outreach_research.reserve_count()","not verified_backlog and daily_used>=daily_max","not verified_backlog and (added>=max_total"]) assert.ok(s.includes(check),check);
  assert.ok(s.indexOf("existing_or_excluded")<s.indexOf("not verified_backlog and outreach_research.reserve_count()"));
});
test("approval and intake drain no longer stop at reserve level",()=>{
  const [s]=body("drain_verified_intake");
  assert.doesNotMatch(s,/exit when|then exit/);
  assert.match(s,/for update skip locked/);
  assert.match(s,/exception when others/);
  assert.match(s,/hold_permission_or_job/);
  assert.match(s,/submit_qualification_evidence/);
  const [d]=body("drain_qualification_jobs");
  assert.match(d,/if result='paused' then exit/);
  assert.match(d,/exception when others/);
  const preparers=["prepare_draft","prepare_legacy_draft","prepare_professional_draft","prepare_legacy_professional_draft"].flatMap(body);
  assert.equal(preparers.length,5);
  for(const p of preparers){
    assert.doesNotMatch(p,/reserve_count\(/);
    assert.match(p,/auto_approve/);
    assert.match(p,/outreach_suppressions/);
  }
  const [j]=body("process_qualification_job");
  for(const check of ["hold_permission","hold_stale_evidence","hold_identity","hold_evidence","hold_duplicate_or_blocked","hold_template","hold_source_mismatch"]) assert.ok(j.includes(check),check);
});
