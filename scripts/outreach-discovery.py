"""Read-only pilot for Overture organization discovery. No database or mail writes."""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

RELEASE = "2026-11-18.0"
SOURCE = f"s3://overturemaps-us-west-2/release/{RELEASE}/theme=places/type=place/*"
# Bounded pilot areas; not complete state coverage.
AREAS = {
    "NY": (-74.3, 40.45, -73.65, 40.95),
    "PA": (-75.45, 39.75, -74.95, 40.25),
    "FL": (-80.45, 25.55, -80.05, 26.10),
    "GA": (-84.65, 33.55, -84.10, 34.00),
}
MAP = {
    "funeral_home": "funeral_home",
    "funeral_service": "funeral_home",
    "hospice": "hospice",
    "hospice_care": "hospice",
    "assisted_living_facility": "senior_living",
    "retirement_community": "senior_living",
    "senior_living": "senior_living",
}
SOCIAL = {"facebook.com", "instagram.com", "linkedin.com", "yelp.com"}
def normalize(row, state):
    ident, name, category, city, region, country, site, confidence, sources = row
    if country != "US" or str(region).upper() not in (state, "US-" + state):
        return None
    if not ident or not name or not city or category not in MAP or not site:
        return None
    if confidence is None or confidence < 0.7:
        return None
    try:
        url = urlsplit(site)
        host = (url.hostname or "").lower().removeprefix("www.")
        if url.scheme != "https" or url.username or url.password or url.port or not re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,}",host):
            return None
    except ValueError:
        return None
    if any(host == x or host.endswith("." + x) for x in SOCIAL):
        return None
    return {"source_record_id":str(ident), "organization_name":name,
            "organization_type":MAP[category], "city":city, "state":state,
            "country":"US", "website_url":"https://" + host + "/",
            "status":"unverified", "source_release":RELEASE,
            "source_provenance":{"dataset":"Overture Maps Foundation",
                "source":SOURCE,"source_category":category,"confidence":confidence,
                "license_information":"https://docs.overturemaps.org/attribution/",
                "sources":sources}}
def self_test():
    row=("fixture-1","Synthetic funeral home","funeral_home","Test City","NY","US","https://example.com/","0.9",[])
    row=list(row); row[7]=0.9
    assert normalize(row,"NY")["status"]=="unverified"
    assert normalize(row,"PA") is None
    row[6]="https://facebook.com/test"; assert normalize(row,"NY") is None
    row[6]="https://example.com/"; row[2]="restaurant"; assert normalize(row,"NY") is None
    print("Fixture tests passed; no network or database accessed.")
def main():
    p=argparse.ArgumentParser()
    p.add_argument("--state",choices=AREAS,default="NY")
    p.add_argument("--limit",type=int,default=50)
    p.add_argument("--output",default="outreach-discovery.json")
    p.add_argument("--self-test",action="store_true")
    a=p.parse_args()
    if a.self_test: self_test(); return
    if not 1<=a.limit<=500: p.error("limit must be 1–500")
    import duckdb
    db=duckdb.connect()
    db.execute("SET threads=2; SET memory_limit='1GB'; INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")
    x1,y1,x2,y2=AREAS[a.state]
    marks=",".join("?" for _ in MAP)
    sql=f"""SELECT id,names.primary,taxonomy.primary,addresses[1].locality,
       addresses[1].region,addresses[1].country,websites[1],confidence,sources
       FROM read_parquet('{SOURCE}',hive_partitioning=true)
       WHERE bbox.xmin BETWEEN ? AND ? AND bbox.ymin BETWEEN ? AND ?
       AND taxonomy.primary IN ({marks}) AND addresses[1].country='US'
       AND websites[1] IS NOT NULL AND confidence>=0.7
       AND coalesce(operating_status,'open')='open'
       ORDER BY confidence DESC,id LIMIT ?"""
    rows=db.execute(sql,[x1,x2,y1,y2,*MAP.keys(),min(a.limit*5,2500)]).fetchall()
    found={}
    for row in rows:
        record=normalize(row,a.state)
        if record and record["website_url"] not in found:
            found[record["website_url"]]=record
        if len(found)>=a.limit: break
    output={"release":RELEASE,"state":a.state,"status":"discovery_only",
            "records":list(found.values())}
    Path(a.output).write_text(json.dumps(output,indent=2,default=str),encoding="utf-8")
    print(f"Exported {len(found)} unverified records; no email addresses, approvals, or database writes.")
if __name__=="__main__":
    main()
