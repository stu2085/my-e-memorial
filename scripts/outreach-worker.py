"""Research only. Python 3.11+. Read indexed public page evidence from JSON.
python scripts/outreach-worker.py evidence.json [--apply] [--discover]
Input keyed by lowercase domain without www, each value {url,text,checked}.
Use ISO UTC date for checked. Supply rendered text including mailto targets.
Live mode requires psycopg[binary] and OUTREACH_DATABASE_URL. Discovery
also needs the pilot's duckdb installation. No website crawling or sending.
"""
import argparse
import datetime as dt
import json
import os
import re
import runpy
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit


def domain(url):
    try:
        u = urlsplit(url if '://' in url else 'https://' + url)
        if u.scheme in ('http', 'https') and not (u.username or u.password or u.port):
            return (u.hostname or '').lower().removeprefix('www.')
    except ValueError:
        pass
    return ''


def assess(row, evidence, blocked):
    site = domain(row['website_url'] or '')
    if not site:
        return dict(reason='missing_site')
    if site in blocked:
        return dict(reason='existing_domain')
    page = evidence.get(site)
    if not page:
        return dict(reason='no_snapshot')
    url = page['url']
    if not url.startswith('https://') or domain(url) != site:
        return dict(reason='source_mismatch')
    if page.get('checked') != dt.datetime.now(dt.timezone.utc).date().isoformat():
        return dict(reason='refresh_source')
    text = page['text'].lower()
    emails = set(re.findall(r"[a-z0-9._%+'-]+@[a-z0-9.-]+[.][a-z]{2,}\b", text))
    if not emails:
        return dict(reason='no_email_in_evidence')
    if len(emails) != 1:
        return dict(reason='conflicting_addresses', source=url)
    email = emails.pop()
    if email in blocked:
        return dict(reason='suppressed_or_previous')
    if email.split('@')[0] not in ('info','office','contact','hello','general','inquiries') or email.split('@')[1] != site:
        return dict(reason='review_mailbox', source=url)
    name = re.findall('[a-z0-9]+',row['organization_name'].lower())
    if (len(name)<2 or not all(re.search(r'\b'+w+r'\b', text) for w in name[:2])
            or not row['city'] or row['city'].lower() not in text
            or not re.search(r'\b'+re.escape(row['state'].lower())+r'\b', text)):
        return dict(reason='review_identity', source=url)
    return dict(reason='role_address_found', email=email, source=url, checked=page['checked'])


def discover(db, limit):
    import duckdb
    pilot = runpy.run_path(str(Path(__file__).with_name('outreach-discovery.py')))
    key = 'ny_overture_pilot_2026_11_18_0'
    source = db.execute("""select next_offset from public.outreach_research_sources
        where source_key=%s and enabled and not exhausted""",(key,)).fetchone()
    if not source or limit <= 0:
        return
    offset = source['next_offset']
    conn = duckdb.connect()
    conn.execute("SET threads=2; SET memory_limit='1GB'; INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")
    x,y,X,Y = pilot['AREAS']['NY']
    rows = conn.execute(f"""select id,names.primary,taxonomy.primary,addresses[1].locality,
        addresses[1].region,addresses[1].country,websites[1],confidence,sources
        from read_parquet('{pilot["SOURCE"]}',hive_partitioning=true)
        where bbox.xmin between ? and ? and bbox.ymin between ? and ?
        and taxonomy.primary in (select unnest(?)) and addresses[1].country='US'
        and websites[1] is not null and confidence>=0.7
        and coalesce(operating_status,'open')='open'
        order by confidence desc,id limit ? offset ?""",
        [x,X,y,Y,list(pilot['MAP']),limit,offset]).fetchall()
    records = [r for row in rows if (r:=pilot['normalize'](row,'NY'))]
    for r in records:
        r['source_category']=r['source_provenance']['source_category']
    print(db.execute("""select public.outreach_save_discovery_batch(%s,%s,%s,%s,%s::jsonb)""",
          (key,offset,limit,len(rows),json.dumps(records,default=str))).fetchone())


def run(db, evidence, apply, refill):
    if apply:
        db.execute("select pg_advisory_xact_lock(hashtext('outreach-research-worker'))")
    settings = db.execute("select * from public.outreach_settings").fetchone()
    if apply and not settings['research_enabled']:
        raise SystemExit('Research disabled')
    blocked = {r['value'] for r in db.execute("""select lower(email_address) as value from public.outreach_suppressions
        union select lower(to_email) from public.outreach_correspondence
        union select lower(contact_email) from public.outreach_organizations
        union select lower(website_domain) from public.outreach_organizations
        union select qualification_result->>'email' from public.outreach_research_candidates
        where qualification_result->>'reason'='role_address_found'""")}
    counts = db.execute("""select count(*) filter(where status='pending') pending,
        count(*) filter(where qualification_assessed_at >= date_trunc('day',now(),%s)) used
        from public.outreach_research_candidates""",(settings['timezone'],)).fetchone()
    # Approved recipients wait in needs_review until initial dispatch.
    # Template activation and sending switches do not change reserve size.
    reserve = db.execute("""select count(distinct lower(o.contact_email)) as n
        from public.outreach_organizations o cross join public.outreach_settings s
        where o.review_state='approved' and o.status='needs_review'
        and o.contact_verified_at is not null and o.reviewed_at is not null
        and o.manual_followup_date is null and o.contact_source_url like 'https://%'
        and o.contact_email ~ '^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}
    gap = max(0,settings['research_target_reserve']-reserve)
    budget = max(0,settings['research_daily_limit']-counts['used'])
    results = Counter()
    for row in db.execute("""select * from public.outreach_research_candidates
            where status='pending' order by discovered_at,id""").fetchall():
        if apply and (budget<=0 or gap<=0):
            break
        result = assess(row,evidence,blocked)
        results[result['reason']]+=1
        if result.get('email'):
            blocked.add(result['email'])
        if apply and result['reason'] not in ('no_snapshot','refresh_source'):
            changed = db.execute("""update public.outreach_research_candidates set
                qualification_result=%s::jsonb, qualification_assessed_at=now(),
                last_researched_at=now(),research_attempts=research_attempts+1,
                updated_at=now(),status='needs_review'
                where id=%s and status='pending' and updated_at is not distinct from %s""",
                (json.dumps(result),row['id'],row['updated_at'])).rowcount
            budget -= changed
    print('Approved reserve',reserve,'Gap',gap,results)
    if apply and refill:
        discover(db,min(25,budget,gap-counts['pending']))


if __name__=='__main__':
    import psycopg
    from psycopg.rows import dict_row
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('evidence',type=Path)
    parser.add_argument('--apply',action='store_true')
    parser.add_argument('--discover',action='store_true')
    args=parser.parse_args()
    with psycopg.connect(os.environ['OUTREACH_DATABASE_URL'],row_factory=dict_row) as db:
        run(db,json.loads(args.evidence.read_text(encoding='utf8')),args.apply,args.discover)

        and length(trim(o.draft_subject)) between 1 and 300
        and length(trim(o.draft_body)) between 1 and 20000
        and o.draft_subject !~ '[[:cntrl:]]'
        and (o.draft_subject||o.draft_body) !~ '[[][^]]+[]]'
        and position(s.unsubscribe_footer in o.draft_body)=0
        
        and not exists(select from public.outreach_backlinks b where b.organization_id=o.id
            and (b.status='active' or b.first_verified_at is not null))
        and not exists(select from public.outreach_suppressions b where b.organization_id=o.id
            or lower(trim(b.email_address))=lower(o.contact_email))
        and not exists(select from public.outreach_correspondence c where c.organization_id=o.id
            or lower(c.to_email)=lower(o.contact_email))""").fetchone()['n']
    gap = max(0,settings['research_target_reserve']-ready)
    budget = max(0,settings['research_daily_limit']-counts['used'])
    results = Counter()
    for row in db.execute("""select * from public.outreach_research_candidates
            where status='pending' order by discovered_at,id""").fetchall():
        if apply and (budget<=0 or gap<=0):
            break
        result = assess(row,evidence,blocked)
        results[result['reason']]+=1
        if result.get('email'):
            blocked.add(result['email'])
        if apply and result['reason'] not in ('no_snapshot','refresh_source'):
            changed = db.execute("""update public.outreach_research_candidates set
                qualification_result=%s::jsonb, qualification_assessed_at=now(),
                last_researched_at=now(),research_attempts=research_attempts+1,
                updated_at=now(),status='needs_review'
                where id=%s and status='pending' and updated_at is not distinct from %s""",
                (json.dumps(result),row['id'],row['updated_at'])).rowcount
            budget -= changed
    print('Ready',ready,'Gap',gap,results)
    if apply and refill:
        discover(db,min(25,budget,gap-counts['pending']))


if __name__=='__main__':
    import psycopg
    from psycopg.rows import dict_row
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('evidence',type=Path)
    parser.add_argument('--apply',action='store_true')
    parser.add_argument('--discover',action='store_true')
    args=parser.parse_args()
    with psycopg.connect(os.environ['OUTREACH_DATABASE_URL'],row_factory=dict_row) as db:
        run(db,json.loads(args.evidence.read_text(encoding='utf8')),args.apply,args.discover)
