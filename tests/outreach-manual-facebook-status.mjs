import assert from "node:assert/strict";
import {competitorDomainStatus, filterCompetitorDomains, manualFacebookStatus} from "../app/admin/outreach/model.ts";
const base={domain:"example.org",website_url:"https://example.org/",status:"pending",research_note:null,evidence_url:null,checked_at:null,everloved_backlinks:1,forevermissed_backlinks:0};
const attempt=(outcome,facebook_url=null)=>({...base,contact_discovery:{outcome,facebook_url,completed_at:"2027-01-01T00:00:00Z"}});
assert.equal(competitorDomainStatus(attempt("no_published_contact")),manualFacebookStatus);
assert.equal(competitorDomainStatus(attempt("permission_unconfirmed","https://www.facebook.com/example")),manualFacebookStatus);
for(const outcome of ["unavailable","policy_hold","duplicate_or_blocked","verified","ambiguous_contact","error","permission_unconfirmed"])
  assert.notEqual(competitorDomainStatus(attempt(outcome)),manualFacebookStatus);
assert.notEqual(competitorDomainStatus(attempt("policy_hold","https://www.facebook.com/example")),manualFacebookStatus);
for(const status of ["qualified","duplicate","ineligible"])
  assert.equal(competitorDomainStatus({...attempt("no_published_contact"),status}),status);
assert.equal(competitorDomainStatus(attempt("no_published_contact"),new Set(["example.org"])),"existing_prospect");
assert.equal(filterCompetitorDomains([base,attempt("no_published_contact")],"",manualFacebookStatus,"domain").length,1);
assert.equal(filterCompetitorDomains([base,attempt("no_published_contact")],"",manualFacebookStatus,"domain",new Set(["example.org"])).length,0);
console.log("PASS: Facebook manual filter, explicit holds, closed statuses and existing prospect exclusions.");
