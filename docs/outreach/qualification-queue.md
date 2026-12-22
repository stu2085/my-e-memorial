# Event-driven qualification queue (phase 1 proposal)

Status: rollback-tested, not deployed. The existing hourly research task and sending process are unchanged.

## How it works
- A private job is registered on each candidate insert; a migration backfills existing pending / Needs Review candidates.
- A trusted verifier submits a packet containing current independent identity, public business role or qualifying professional contact, same-domain official relevance and contact URLs, and confirmed terms/access checks.
- Submission invokes the existing private qualification functions immediately in the same transaction. A candidate without sufficient evidence stays in Needs Review, including prior permission holds. A duplicate, suppression or history conflict is held. Reserve and auto-approval still use existing settings.
- A bounded recovery function can drain ready or reserve-full jobs. Production scheduling is not configured by this proposal; evaluate a short recovery tick separately. Existing qualification actions synchronize job status through the narrow private trigger.
- No HTTP calls, paid APIs, email sending, changes to existing sending settings, or storage of private personal contact details. No public or service-role access to the job table or direct qualification submission. The private definer trigger exists only to register and synchronize a job for the candidate row being written, with no arbitrary SQL or caller-provided identity.

## Rollback test
Run the proposal and rollback-test file in one explicit transaction with a short lock and statement timeout, ending with rollback. The test intentionally raises an exception to prevent committing even on success. The synthetic `.invalid` fixtures check registration, missing evidence, permission and role safeguards, immediate qualification, repeat prevention, recovery drain, no correspondence, and access grants. Both approved drafts and reserve increases were observed only inside the rolled-back transaction. No production schema migration or Vercel deployment was made.

## Remaining work / release gates
1. Review the production migration and role privileges with owner approval before applying. Confirm post-migration backfill counts, RLS, and no sent correspondence.
2. Integrate the existing researcher and/or an administrator evidence intake with the private submission function. Existing direct qualification functions are retained; no change to the researcher until approved.
3. For fully autonomous research without ChatGPT, choose a permitted evidence source/verification mechanism. A domain or email by itself is not identity/relevance/access evidence, and the existing candidate table does not provide verified contact email data for most pending rows. Do not use bulk scraping, bypass terms, or silently infer eligibility. No paid provider is configured.
4. Add recovery scheduling, status display and operational monitoring; run an unattended end-to-end test before disabling the existing research process.
5. Backlog classification and live approvals must preserve all existing permission, duplicate, suppression, identity, contact and template checks. The reserve cap remains in force.

The proposed SQL is kept under docs, not in the production migrations directory, until approved.
