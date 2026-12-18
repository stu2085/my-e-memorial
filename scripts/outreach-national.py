"""Read-only national research shortlist. No requests to candidate sites.
Run python scripts/outreach-national.py with OUTREACH_DATABASE_URL and
psycopg[binary], duckdb 2.0.1. Uses the shared worker's pinned release.
Output excludes email addresses. Each lead still needs independent evidence
and an official general contact page before weekly import and preparation.
"""
import json
import os
import runpy
from pathlib import Path

pilot = runpy.run_path(str(Path(__file__).with_name('outreach-discovery.py')))
worker = runpy.run_path(str(Path(__file__).with_name('outreach-worker.py')))


def fetch_rows():
    import duckdb
    with duckdb.connect() as conn:
        conn.execute("SET threads=4; SET memory_limit='1GB'; INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'")
        return conn.execute(f"""select id,names.primary,taxonomy.primary,addresses[1].locality,
            addresses[1].region,addresses[1].country,websites[1],confidence,sources,emails
            from read_parquet('{pilot["SOURCE"]}',hive_partitioning=true)
            where bbox.xmin between -180 and -65 and bbox.ymin between 18 and 72
            and taxonomy.primary in (select unnest(?)) and addresses[1].country='US'
            and confidence>=0.7 and websites[1] is not null
            and coalesce(operating_status,'open')='open'
            and len(emails)=1 and regexp_matches(lower(emails[1]),'^(info|office|contact|general|hello)@')
            qualify row_number() over (partition by replace(addresses[1].region,'US-','')
              order by confidence desc,id)<=40""",[list(pilot['MAP'])]).fetchall()


def shortlist(rows, plan, blocked, limit):
    rows = sorted(rows,key=lambda r:(-r[7],r[0]))
    seen = set(blocked)
    output = []
    for week, region, vacancies in plan:
        if vacancies <= 0:
            continue
        for item in worker['select_batch'](rows,region,pilot,seen):
            if len(output)>=limit:
                return output
            site = worker['domain'](item['website_url'])
            name = ''.join(c for c in item['organization_name'].lower() if c.isalnum())
            if not name or site in seen or name in seen:
                continue
            seen.update([site,name])
            output.append(dict(week=str(week),state=region,city=item['city'],
                organization=item['organization_name'],category=item['organization_type'],
                domain=site,record=item['source_record_id'],release=pilot['RELEASE'],
                status='unverified'))
            vacancies -= 1
            if not vacancies:
                break
    return output


def plan_run(db):
    remaining = db.execute("""select least(25,
        research_target_reserve-outreach_research.reserve_count(),
        research_daily_limit-(select count(*) from public.outreach_research_candidates
          where source_key='weekly_national' and
          (discovered_at at time zone 'America/New_York')::date =
          (now() at time zone 'America/New_York')::date))
        from public.outreach_settings where id=1""").fetchone()[0]
    if remaining <= 0:
        return []
    plan = db.execute("""select monday,region,target-imported from
        (select date_trunc('week',now() at time zone 'America/New_York')::date + n*7 monday
         from generate_series(0,7) n) weeks
        cross join lateral outreach_research.week_plan(monday)
        where target>imported order by monday,target-imported desc,region""").fetchall()
    if not plan:
        return []
    excluded = db.execute("""select outreach_research.domain_of(website_url) from public.outreach_research_candidates
        union select lower(website_domain) from public.outreach_organizations
        union select outreach_research.domain_of(source_url) from public.outreach_backlinks
        union select regexp_replace(lower(organization_name),'[^a-z0-9]','','g') from public.outreach_organizations
        union select regexp_replace(lower(organization_name),'[^a-z0-9]','','g') from public.outreach_research_candidates
        union select split_part(lower(trim(email_address)),'@',2) from public.outreach_suppressions
        union select split_part(lower(trim(case when direction='incoming' then from_email else to_email end)),'@',2)
          from public.outreach_correspondence""").fetchall()
    db.rollback()
    return shortlist(fetch_rows(),plan,{r[0] for r in excluded},remaining)


if __name__=='__main__':
    import psycopg
    with psycopg.connect(os.environ['OUTREACH_DATABASE_URL']) as connection:
        connection.read_only=True
        print(json.dumps(plan_run(connection),ensure_ascii=False,indent=2))
