"""Research only. Python 3.11+. Read indexed public page evidence from JSON.
python scripts/outreach-worker.py [evidence.json] [--collect] [--apply] [--discover]
Input keyed by lowercase domain without www, each value {url,text,checked}.
Use ISO UTC date for checked. Supply rendered text including mailto targets.
Live mode requires psycopg[binary] and OUTREACH_DATABASE_URL. Discovery
also needs the pilot's duckdb installation. --collect reads only exact HTTPS pages with active candidate-specific
permissions and requires research_enabled. No link following or sending.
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


import http.client
import ipaddress
import socket
import ssl
from html.parser import HTMLParser
from urllib.parse import unquote


class PageText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'template', 'noscript'):
            self.skip += 1
        href = dict(attrs).get('href') or ''
        if not self.skip and tag == 'a' and href.lower().startswith('mailto:'):
            self.parts.append(unquote(href[7:].split('?')[0]))

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'template', 'noscript'):
            self.skip = max(0, self.skip - 1)

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def read_public_html(url):
    # Use one public IPv4 address for both validation and connection.
    # Certificate validation and Host still use the approved DNS name.
    u = urlsplit(url)
    if (u.scheme != 'https' or not re.fullmatch(r'[a-z0-9.-]+[.][a-z]{2,}', u.netloc)
            or u.fragment or u.query or '\\' in url or not url.isascii()
            or any(ord(c) <= 32 or ord(c) == 127 for c in url)):
        raise ValueError('Invalid page URL')
    addr = socket.getaddrinfo(u.hostname,443,socket.AF_INET,socket.SOCK_STREAM)[0][4]
    ip = ipaddress.ip_address(addr[0])
    if not ip.is_global or ip.is_multicast or ip.is_reserved:
        raise ValueError('Nonpublic address')
    context = ssl.create_default_context()
    conn = http.client.HTTPSConnection(u.hostname, timeout=5, context=context)
    try:
        with socket.create_connection(addr,timeout=5) as raw:
            conn.sock = context.wrap_socket(raw,server_hostname=u.hostname)
            conn.request('GET',u.path or '/',headers={'User-Agent':'MyEMemorial-Research/1.0'})
            response = conn.getresponse()
            if response.status != 200 or response.headers.get_content_type() != 'text/html':
                raise ValueError('Unsupported response')
            data = response.read(1000001)
            if len(data)>1000000:
                raise ValueError('Page too large')
            return data.decode(response.headers.get_content_charset() or 'utf-8')
    finally:
        conn.close()


def collect(row, urls, fetch=read_public_html):
    site = domain(row['website_url'] or '')
    pages = []
    for url in dict.fromkeys(urls):
        if not site or not url.startswith('https://') or domain(url) != site:
            return dict(reason='source_mismatch')
        try:
            parser = PageText()
            parser.feed(fetch(url))
            parser.close()
        except (OSError, ValueError, LookupError, http.client.HTTPException):
            return dict(reason='retry_page')
        pages.append((url,' '.join(' '.join(parser.parts).split())))
    if not pages:
        return dict(reason='no_permission')
    # Keep every address for conflict checks and cite the page containing it.
    source = next((url for url,body in pages if '@' in body),pages[0][0])
    return dict(url=source,text=' '.join(body for _,body in pages),
                checked=dt.datetime.now(dt.timezone.utc).date().isoformat())


def domain(url):
    try:
        u = urlsplit(url if '://' in url else 'https://' + url)
        if u.scheme in ('http', 'https') and not (u.username or u.password or u.port):
            return (u.hostname or '').lower().removeprefix('www.')
    except ValueError:
        pass
    return ''


ROLES = ('info','office','contact','hello','general','inquiries')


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
    if email.split('@')[0] not in ROLES or email.split('@')[1] != site:
        return dict(reason='review_mailbox', source=url)
    name = re.findall('[a-z0-9]+',row['organization_name'].lower())
    if (len(name)<2 or not all(re.search(r'\b'+w+r'\b', text) for w in name[:2])
            or not row['city'] or row['city'].lower() not in text
            or not re.search(r'\b'+re.escape(row['state'].lower())+r'\b', text)):
        return dict(reason='review_identity', source=url)
    return dict(reason='role_address_found', email=email, source=url, checked=page['checked'])


def directory_hint(row, state, pilot):
    """A directory match is a research hint only. Keep the original URL."""
    *fields, addresses = row
    if not fields[6] or not addresses:
        return None
    original = fields[6]
    # Reuse the pilot's host/category validation, keeping HTTP only as metadata.
    if original.startswith('http://'):
        fields[6] = 'https://' + original[7:]
    candidate = pilot['normalize'](fields, state)
    if not candidate:
        return None
    site = domain(candidate['website_url'])
    emails = {a.strip().lower() for a in addresses if isinstance(a,str) and a.strip()}
    if len(emails) != 1:
        return None
    email = emails.pop()
    if email not in {role+'@'+site for role in ROLES}:
        return None
    candidate['website_url'] = original
    candidate['source_category'] = fields[2]
    candidate['source_provenance'].update(original_site=original,
                                          unverified_role_email=email)
    return candidate


def select_batch(rows, state, pilot, blocked):
    records = []
    seen = set()
    for row in rows:
        hint = directory_hint(row,state,pilot)
        if not hint:
            continue
        site = domain(hint['website_url'])
        email = hint['source_provenance']['unverified_role_email']
        if site in seen or site in blocked or email in blocked:
            continue
        seen.add(site)
        records.append(hint)
    return records


def discover(db, limit, blocked):
    if limit <= 0:
        return
    import duckdb
    pilot = runpy.run_path(str(Path(__file__).with_name('outreach-discovery.py')))
    key = 'ny_overture_pilot_2026_11_18_0'
    source = db.execute("""select next_offset from public.outreach_research_sources
        where source_key=%s and enabled and not exhausted""",(key,)).fetchone()
    if not source:
        return
    offset = source['next_offset']
    conn = duckdb.connect()
    conn.execute("SET threads=2; SET memory_limit='1GB'; INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")
    x,y,X,Y = pilot['AREAS']['NY']
    rows = conn.execute(f"""select id,names.primary,taxonomy.primary,addresses[1].locality,
        addresses[1].region,addresses[1].country,websites[1],confidence,sources,emails
        from read_parquet('{pilot["SOURCE"]}',hive_partitioning=true)
        where bbox.xmin between ? and ? and bbox.ymin between ? and ?
        and taxonomy.primary in (select unnest(?)) and addresses[1].country='US'
        and websites[1] is not null and confidence>=0.7
        and coalesce(operating_status,'open')='open'
        order by confidence desc,id limit ? offset ?""",
        [x,X,y,Y,list(pilot['MAP']),limit,offset]).fetchall()
    # Keep the pilot ordering and raw offset even for skipped or duplicate rows.
    existing = db.execute("""select website_url from public.outreach_research_candidates
        where website_url is not null""")
    excluded = blocked | {domain(item['website_url']) for item in existing}
    records = select_batch(rows,'NY',pilot,excluded)
    print(db.execute("""select public.outreach_save_discovery_batch(%s,%s,%s,%s,%s::jsonb)""",
          (key,offset,limit,len(rows),json.dumps(records,default=str))).fetchone())


def run(db, evidence, apply, refill, live=False):
    if apply:
        db.execute("select pg_advisory_xact_lock(hashtext('outreach-research-worker'))")
    settings = db.execute("select * from public.outreach_settings").fetchone()
    if (live or apply) and not settings['research_enabled']:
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
        and o.contact_email ~ '^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}$'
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
    gap = max(0,settings['research_target_reserve']-reserve)
    budget = max(0,settings['research_daily_limit']-counts['used'])
    results = Counter()
    remaining = min(25, budget, gap)
    for row in db.execute("""select * from public.outreach_research_candidates
            where status='pending' order by discovered_at,id""").fetchall():
        if apply and (budget<=0 or gap<=0):
            break
        site = domain(row['website_url'] or '')
        if live and site and site not in blocked:
            if remaining <= 0:
                break
            permissions = db.execute("""select distinct page_url from public.outreach_website_permissions
                where candidate_id=%s and website_url=%s and revoked_at is null
                and reviewed_at<=clock_timestamp() and expires_at>clock_timestamp()
                order by page_url limit 4""",(row['id'],row['website_url'])).fetchall()
            if len(permissions)>3:
                results['review_permissions']+=1
                continue
            if permissions:
                remaining -= 1
            page = collect(row,[p['page_url'] for p in permissions])
            if 'reason' in page:
                results[page['reason']]+=1
                continue
            result = assess(row,{site:page},blocked)
        else:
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
        discover(db,min(25,budget,gap-counts['pending']),blocked)


if __name__=='__main__':
    import psycopg
    from psycopg.rows import dict_row
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('evidence',type=Path,nargs='?')
    parser.add_argument('--collect',action='store_true')
    parser.add_argument('--apply',action='store_true')
    parser.add_argument('--discover',action='store_true')
    args=parser.parse_args()
    if bool(args.evidence)==args.collect:
        parser.error('Provide either an evidence file or --collect')
    with psycopg.connect(os.environ['OUTREACH_DATABASE_URL'],row_factory=dict_row) as db:
        run(db,json.loads(args.evidence.read_text(encoding='utf8')) if args.evidence else {},
            args.apply,args.discover,args.collect)

