import assert from "node:assert/strict";
import {competitorDomainStatus, filterCompetitorDomains, manualFacebookStatus,locationReviewStatus,accessRestrictedStatus,relevanceUnverifiedStatus,manualBacklinkStatuses} from "../app/admin/outreach/model.ts";
const base={domain:"example.org",website_url:"https://example.org/",status:"pending",research_note:null,evidence_url:null,checked_at:null,everloved_backlinks:1,forevermissed_backlinks:0};
const attempt=(outcome,failure_detail=null,facebook_url=null)=>({...base,contact_discovery:{outcome,facebook_url,failure_detail,completed_at:"2027-01-01T00:00:00Z"}});
for (const outcome of ["unavailable","permission_unconfirmed","contact_unavailable","no_published_contact","ambiguous_contact","identity_unconfirmed"]){
  assert.equal(competitorDomainStatus(attempt(outcome)),relevanceUnverifiedStatus);
  assert.ok(!manualBacklinkStatuses.includes(competitorDomainStatus(attempt(outcome))));
}
for (const outcome of ["unavailable","permission_unconfirmed","contact_unavailable","ambiguous_contact"]){
  assert.equal(competitorDomainStatus(attempt(outcome,"relevance_confirmed_us:page_timeout")),accessRestrictedStatus);
  assert.equal(filterCompetitorDomains([attempt(outcome),attempt(outcome,"relevance_confirmed_us")],"",accessRestrictedStatus,"domain").length,1);
}
assert.equal(competitorDomainStatus(attempt("no_published_contact","relevance_confirmed_us")),manualFacebookStatus);
assert.equal(competitorDomainStatus(attempt("policy_hold","relevance_confirmed_us")),"policy_hold");
assert.ok(!manualBacklinkStatuses.includes("policy_hold"));
assert.equal(competitorDomainStatus(attempt("identity_unconfirmed","relevance_confirmed_identity_unverified")),locationReviewStatus);
assert.ok(!manualBacklinkStatuses.includes(locationReviewStatus));
for(const reason of ["confirmed_outside_us","confirmed_unrelated"])assert.equal(competitorDomainStatus(attempt("invalid_source",reason)),"ineligible");
for(const status of ["qualified","duplicate","ineligible"])assert.equal(competitorDomainStatus({...attempt("permission_unconfirmed","relevance_confirmed_us"),status}),status);
assert.equal(competitorDomainStatus(attempt("no_published_contact","relevance_confirmed_us"),new Set(["example.org"])),"existing_prospect");
assert.equal(filterCompetitorDomains([base,attempt("no_published_contact","relevance_confirmed_us")],"",manualFacebookStatus,"domain").length,1);
assert.equal(filterCompetitorDomains([base,attempt("no_published_contact","relevance_confirmed_us")],"",manualFacebookStatus,"domain",new Set(["example.org"])).length,0);
console.log("PASS: manual review requires confirmed identity and relevance; old inaccessible sources, policy holds, and unknown location are excluded.");
import {readFileSync} from "node:fs";
const ui=readFileSync(new URL("../app/admin/outreach/OutreachClient.tsx", import.meta.url),"utf8");
const api=readFileSync(new URL("../app/api/admin/outreach/route.ts", import.meta.url),"utf8");
assert.match(ui, /Mark ineligible<\/button>/);
assert.match(ui, /request\("markBacklinkIneligible"/);
const disposition=api.split('if (op === "markBacklinkIneligible") {')[1].split('if (op === "competitorDomains") {')[0];
for(const guard of ['VERCEL_ENV !== "production"', 'attempt.data?.completed_at','existing.data?.length','manualBacklinkStatuses','expectedStatus','expectedCheckedAt','expectedNote','status:"ineligible"','Manual ineligible: ','eq("status",source.data.status)']) assert.ok(disposition.includes(guard),guard);
assert.doesNotMatch(disposition,/submitOutreach|\.delete\(|\.rpc\(/);
assert.match(ui,/Access Restricted - Manual needed/);
console.log("PASS: administrator ineligibility action retains guardrails and source history.");
