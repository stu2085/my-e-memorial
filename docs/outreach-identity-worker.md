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
