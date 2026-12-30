# Dedicated outreach research — identity pilot (stage 1)

The existing mail sender, templates, approval safeguards and private qualification functions are unchanged. This is intentionally an **identity-only** stage, not a replacement for complete automated contact qualification. No email addresses are retrieved, no candidate sites are fetched, and no messages are sent. A Wikidata country-and-website match is an independent identity hint, not proof of organization category, eligibility, relevance, location or a verified contact. Never mark a domain qualified for this reason alone.

## Source and validation

Wikidata structured data is CC0. Use the public Query Service with a descriptive User-Agent, bounded exact official-website lookups, no fuzzy scans, a 20-second timeout and backing off on HTTP 429/503. Source documentation: https://www.wikidata.org/wiki/Wikidata:Data_access and https://www.mediawiki.org/wiki/Wikidata_Query_Service/Implementation. The public source receives only the domain string variants from the queue; it receives no recipient details, memorial data, messages or secrets. No paid search API is used.

- At most eight imported domains per invocation, prioritizing domains linking to both competitors.
- A unique exact P856/P17=US result stores a Wikidata entity URL as an identity lead and marks the domain needs_review; ambiguous or absent matches defer, not reject.
- A source-row compare-and-set claim prevents overlapping runs; stale claims recover automatically. Each separate domain update matches the previous status and check timestamp to avoid overwriting concurrent assessments. Source next_offset is an informational committed-results count; domain status is authoritative.
- A verified reserve at or above the target stops the run. Unavailable/invalid API responses don't classify domains. Provider backoff is persisted and honored. No permission holds are cleared.
- The source pilot uses a separate enable switch and source record from the disabled legacy independent email discovery program.

## Release gate

The route requires CRON_SECRET, production Vercel environment, MYEM_OUTREACH_IDENTITY_ENABLED=true, and an enabled source record with source_key=competitor_wikidata_identity_v1. It remains disabled if either of the two enable controls is absent. The planned hourly cron is at minute 17. Do not enable until the pilot is reviewed and permission to run it is given. Register a dedicated source record with source_name='Wikidata exact US identity pilot', source_url='https://query-next.wikidata.org/sparql', enabled=false, exhausted=false, next_offset=0; do not alter any existing source. To stop, unset/disable the flag and disable only that source record. No production changes are required for preview testing.

## Outstanding work before full independent outreach research

Existing private qualification requires confirmed official-site relevance, independent identity, permitted website access, an explicitly published business-role mailbox and a source page. Current imported backlinks are domain counts only. No website permissions are currently recorded. The next stage must establish a permitted source of linking-page and official contact evidence. Do not infer website permission from robots.txt, guess addresses, or submit unverifiable evidence; those steps would defeat the existing safeguards. A qualified evidence bridge must be explicitly server-restricted and call the existing submit_qualification_evidence routine rather than recreate or bypass its qualification checks.

Tests: node tests/outreach-identity.cjs and node tests/outreach-identity-cron.cjs. Optional OUTREACH_IDENTITY_LIVE_TEST=true tests eight generic public example domains with the live data source. The isolated QA run used no Supabase credentials or email access.

## Stage 2 — permitted contact-page research

This stage is a **contact evidence collector**, not an email finder that is free to crawl the full competitor list. It uses the existing, administrator-reviewed `public.outreach_website_permissions` table. A permission must identify the candidate, exact HTTPS page, permitted purpose/basis, review notes and unexpired, unrevoked review. A robots.txt allowance alone is not permission. An authorized homepage may reveal Contact Us/About links as leads for permission review; the worker never follows these links automatically, guesses paths, guesses addresses, submits forms, follows redirects or executes page JavaScript. If an official Contact Us page is authorized separately, it can be checked independently.

The worker checks public IPv4 DNS, pins the connection address during TLS verification of the intended host, uses a named crawler, respects robots exclusions and declared delays, rejects redirected/oversized/non-HTML/challenge responses, and times out. It only records visible, same-domain business-role mailbox leads, excludes named/personal addresses, suppresses recognizable clinical/crisis contexts, and records exact source and permission details. Static HTML parsing cannot conclusively establish context, organization identity, category or real mailbox ownership; leads require the existing qualification assessment. Do not use them directly for sending.

The evidence lives in `outreach_research_candidates.qualification_result.permitted_contact_leads[permission_id]`. Existing qualification fields and status are retained via concurrent-write protection. Permission is reread immediately before and after the page check; an asynchronous revocation may still occur between a check and write, so qualification must check current permission again. This stage stores a lead or a limited check result, not a recipient, approval or unsent letter. Never count it in approved reserve. Existing qualification may replace this temporary JSON field; it is not the final recipient audit trail.

A separate hourly source at minute 37 checks at most three pages, at most one per domain per run, and rotates through up to 20 permission rows. The same permission version is rechecked no more frequently than seven days. It stops at the existing reserve target. No change to mail dispatch, eligibility, daily limits, templates, suppression, or the old independent discovery pilot.

### Release gate and practical work remaining

The route requires the existing cron secret, production environment, `MYEM_OUTREACH_CONTACT_ENABLED=true`, and an explicitly enabled `outreach_research_sources` record with source_key=`permitted_contact_pages_v1`. Keep both disabled until reviewed. No migration is needed for this collector. If later approved, register a separate source row with an appropriate source_name, source_url referring to the official research program, enabled=false, exhausted=false, next_offset=0; never change any existing source or permissions. Unset the contact flag and disable only its source to stop it.

As observed on Dec 27, 2026, 847 imported domains are pending, 99 link to both competitors, the reserve is 22, and the site permission table has zero rows. Therefore even if enabled, the collector would find no permitted pages today. The next operational work is to establish actual permissions and confirmed relevant US organizations using permitted sources, create the corresponding candidate records using the existing intake workflow, and integrate valid contact findings with the existing private qualification gate. The original competitor domains are not 847 verified email recipients. No fabricated permission rows, mailing-list uploads, or auto-approval changes are permitted. A real qualified-lead pilot is required before release.

Tests (no real website or database requests): `node tests/outreach-permitted-contact.cjs`, `node tests/outreach-permitted-contact-cron.cjs`. Existing backlink and identity tests also pass.
