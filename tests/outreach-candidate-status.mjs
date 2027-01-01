import assert from "node:assert/strict";
import { researchStatus, manualContactReview, researchNeedsReview } from "../app/admin/outreach/model.ts";
for (const reason of ["website_terms_permission_required", "website_permission_unconfirmed", "website_terms_restrict_automation"]) {
  assert.equal(researchStatus({status:"needs_review",qualification_reason:reason}),"permission_hold");
}
for (const reason of ["outside_target",null,"website_permission_unconfirmed"]) {
  assert.equal(researchStatus({status:"rejected",qualification_reason:reason}),"doesn't qualify");
}
for (const status of ["pending","needs_review","processed"]) {
  assert.equal(researchStatus({status,qualification_reason:"review_mailbox"}),status);
}
assert.equal(researchStatus({status:"needs_review"}),"needs_review");
console.log("PASS: candidate labels distinguish rejections, permission holds, open and processed");

// Reopening is distinct from eligibility for approval or bulk rejection.
import { readFileSync } from "node:fs";
const ui = readFileSync(new URL("../app/admin/outreach/OutreachClient.tsx", import.meta.url), "utf8");
const api = readFileSync(new URL("../app/api/admin/outreach/route.ts", import.meta.url), "utf8");
assert.match(ui, /research && r\.status === "rejected"/);
assert.match(ui, /save\("reopenCandidate", \{ id: r\.id \}/);
const reopen = api.split('if (op === "reopenCandidate") {')[1].split('if (op === "save") {')[0];
assert.match(reopen, /status: "needs_review"/);
assert.match(reopen, /\.eq\("status", "rejected"\)\.eq\("country", "US"\)/);
assert.doesNotMatch(reopen, /submitOutreach|review_state:|research_error:|qualification_result:/);
assert.match(api, /\.not\("approved_at", "is", null\)\s*\.eq\("active", true\)/);
console.log("PASS: rejected-candidate manual reopening does not send or approve; active templates only");

for (const reason of ["review_mailbox","role_mailbox_unverified","website_terms_restrict_automation"]) {
  assert.equal(manualContactReview({status:"needs_review",qualification_reason:reason}),true);
  for(const status of ["processed","rejected","unsubscribed","pending"]) assert.equal(manualContactReview({status,qualification_reason:reason}),false);
}
assert.match(ui, /research && <button onClick=\{\(\) => \{open\(\{r,candidate:true,researchDetails:true\}\)/);
const editResearch=api.split('if (op === "saveResearchDetails") {')[1].split('if (op === "reopenCandidate") {')[0];
assert.match(editResearch,/source_provenance:withManualResearchProvenance\(prior,manual_research\)/);
assert.match(editResearch,/\.eq\("updated_at",b.version\)/);
assert.doesNotMatch(editResearch,/\.update\(\{\s*status:|submitOutreach|review_state:/);
console.log("PASS: all-status research edits preserve approval and history; priority filter excludes closed records");

for (const status of ["pending", "needs_review"]) assert.equal(researchNeedsReview({status}),true);
for (const status of ["processed", "rejected", "unsubscribed"]) assert.equal(researchNeedsReview({status}),false);
assert.match(ui, /filter === "needs_review_all" \? researchNeedsReview\(r\)/);
assert.match(ui, /setFilter\("needs_review_all"\);setState\(""\);find\(""\);pick\(\[\]\)/);
assert.match(ui, /d\.candidates\.filter\(researchNeedsReview\)\.length/);
console.log("PASS: one click includes all unresolved research candidates without altering persisted states");

assert.doesNotMatch(ui, /Prospect Domains Awaiting Qualification/);
assert.match(ui, /"Letters",\s*"Research",\s*"Competitor Domains"/);
assert.match(ui, /Prospect Discovery/);
assert.match(ui, /manualAdd \? "addManualProspect" : "save"/);
assert.match(ui, /Add and approve prospect/);
const manualApi=api.split('if (op === "addManualProspect") {')[1].split('if (op === "save") {')[0];
assert.match(manualApi,/VERCEL_ENV !== "production"/);
assert.match(manualApi,/b\.verified!==true/);
assert.match(manualApi,/outreach_add_verified_manual_prospect/);
assert.doesNotMatch(manualApi,/submitOutreach/);
const migration=readFileSync(new URL("../supabase/migrations/20270101214443_outreach_manual_verified_prospect_intake.sql",import.meta.url),"utf8");
for(const guard of ["security invoker","outreach_check_recipient_conflicts","outreach_suppressions","outreach_correspondence","auto_approve","outreach_admin_change('save'","outreach_admin_change('approve'","from public,anon,authenticated","to service_role"]) assert.ok(migration.includes(guard),guard);
console.log("PASS: manual prospect admission is verified, template-driven, atomic, and separate from discovery");

import {manualResearchFromProvenance,withManualResearchProvenance} from "../app/admin/outreach/model.ts";
const original=[{method:"original",fit:"original fit",source:"https://fixture.org/"},{method:"prior check"}];
const annotation={email:"office@fixture.org",source:"https://fixture.org/contact"};
const result=withManualResearchProvenance(original,annotation);
assert.deepEqual(result.slice(0,original.length),original);
assert.deepEqual(result[0],original[0]);
assert.deepEqual(manualResearchFromProvenance(result),annotation);
assert.deepEqual(manualResearchFromProvenance([...result,{method:"later check"}]),annotation);
const next=withManualResearchProvenance(result,{...annotation,email:"info@fixture.org"});
assert.equal(manualResearchFromProvenance(next).email,"info@fixture.org");
assert.deepEqual(manualResearchFromProvenance(withManualResearchProvenance({old:"evidence"},annotation)),annotation);
assert.deepEqual(manualResearchFromProvenance(withManualResearchProvenance(null,annotation)),annotation);
assert.throws(()=>withManualResearchProvenance("bad data",annotation));
console.log("PASS: manual research edits preserve legacy array provenance and original qualification evidence.");
