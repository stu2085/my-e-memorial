import assert from "node:assert/strict";
import {competitorDomainStatus, filterCompetitorDomains, manualFacebookStatus,locationReviewStatus,accessRestrictedStatus,manualBacklinkStatuses} from "../app/admin/outreach/model.ts";
const base={domain:"example.org",website_url:"https://example.org/",status:"pending",research_note:null,evidence_url:null,checked_at:null,everloved_backlinks:1,forevermissed_backlinks:0};
const attempt=(outcome,facebook_url=null)=>({...base,contact_discovery:{outcome,facebook_url,completed_at:"2027-01-01T00:00:00Z"}});
assert.equal(competitorDomainStatus(attempt("no_published_contact")),manualFacebookStatus);
assert.equal(competitorDomainStatus(attempt("permission_unconfirmed","https://www.facebook.com/example")),accessRestrictedStatus);
const usAttempt=attempt("permission_unconfirmed","https://www.facebook.com/example");
usAttempt.contact_discovery.failure_detail="us_location_confirmed";
assert.equal(competitorDomainStatus(usAttempt),accessRestrictedStatus);
const foreignAttempt=attempt("invalid_source");
foreignAttempt.contact_discovery.failure_detail="confirmed_outside_us";
assert.equal(competitorDomainStatus(foreignAttempt),"ineligible");
for(const outcome of ["unavailable","policy_hold","duplicate_or_blocked","verified","ambiguous_contact","error","permission_unconfirmed"])
  assert.notEqual(competitorDomainStatus(attempt(outcome)),manualFacebookStatus);
assert.notEqual(competitorDomainStatus(attempt("policy_hold","https://www.facebook.com/example")),manualFacebookStatus);
for(const status of ["qualified","duplicate","ineligible"])
  assert.equal(competitorDomainStatus({...attempt("no_published_contact"),status}),status);
assert.equal(competitorDomainStatus(attempt("no_published_contact"),new Set(["example.org"])),"existing_prospect");
assert.equal(filterCompetitorDomains([base,attempt("no_published_contact")],"",manualFacebookStatus,"domain").length,1);
assert.equal(filterCompetitorDomains([base,attempt("no_published_contact")],"",manualFacebookStatus,"domain",new Set(["example.org"])).length,0);
console.log("PASS: Facebook manual filter, explicit holds, closed statuses and existing prospect exclusions.");

import {readFileSync} from "node:fs";
const ui=readFileSync(new URL("../app/admin/outreach/OutreachClient.tsx", import.meta.url),"utf8");
const api=readFileSync(new URL("../app/api/admin/outreach/route.ts", import.meta.url),"utf8");
assert.match(ui, /Mark ineligible<\/button>/);
assert.match(ui, /request\("markBacklinkIneligible"/);
const disposition=api.split('if (op === "markBacklinkIneligible") {')[1].split('if (op === "competitorDomains") {')[0];
for(const guard of ['VERCEL_ENV !== "production"', 'attempt.data?.completed_at','existing.data?.length','manualBacklinkStatuses','expectedStatus','expectedCheckedAt','expectedNote','status:"ineligible"','Manual ineligible: ','eq("status",source.data.status)']) assert.ok(disposition.includes(guard),guard);
assert.doesNotMatch(disposition,/submitOutreach|\.delete\(|\.rpc\(/);
assert.equal(filterCompetitorDomains([{...attempt("no_published_contact"),status:"ineligible"}],"",manualFacebookStatus,"domain").length,0);
console.log("PASS: ineligible action preserves source history, rejects stale changes and removes the source from manual approval.");

for(const outcome of ["unavailable","policy_hold","permission_unconfirmed","contact_unavailable"]){
  const source=attempt(outcome);
  assert.equal(competitorDomainStatus(source),accessRestrictedStatus);
  assert.equal(filterCompetitorDomains([source],"",accessRestrictedStatus,"domain").length,1);
  assert.equal(competitorDomainStatus({...source,status:"qualified"}),"qualified");
  assert.equal(competitorDomainStatus(source,new Set(["example.org"])),"existing_prospect");
}
assert.ok(manualBacklinkStatuses.includes(accessRestrictedStatus));
assert.equal(competitorDomainStatus(attempt("identity_unconfirmed")),locationReviewStatus);
assert.match(ui,/Access Restricted - Manual needed/);
console.log("PASS: access-restricted/manual queue includes all completed access/permission failures; preserves closed and existing prospects.");
