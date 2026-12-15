# Outreach discovery pilot

This is a bounded, read-only discovery test, not a deployed qualification worker.
Source: Overture Maps Places release 2026-11-18.0. See https://docs.overturemaps.org/getting-data/ and https://docs.overturemaps.org/attribution/ for source licenses and attribution.
It extracts organization identity, category, website, city/state and source provenance only. No email or phone fields, no network requests to listed websites, no Supabase writes, no sending. The three pilot category mappings must be reviewed against actual returned records; genealogy, grief support and memorial resources need a separate permitted source. The selected city bounds do not represent whole states.

Python 3.11+:
```powershell
py -3 -m pip install duckdb==2.0.1
py -3 scripts/outreach-discovery.py --self-test
py -3 scripts/outreach-discovery.py --state NY --limit 50 --output outreach-discovery-ny.json
```

Review output and actual cloud-query performance before increasing the limit or importing into the unqualified candidate queue. No directory record establishes contact verification. Do not approve or send based on this export. Any qualification worker must respect access restrictions and confirm business-role evidence, suppression and previous-contact checks. Cloud data access has not been tested in ChatGPT's network-restricted environment.
