import assert from "node:assert/strict";
import { researchStatus } from "../app/admin/outreach/model.ts";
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
