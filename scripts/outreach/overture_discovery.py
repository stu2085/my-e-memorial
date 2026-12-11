import argparse
import duckdb
import json

RELEASE = "2026-11-18.0"

CATEGORIES = {
    "funeral_home": [
        "funeral_service",
        "cremation_service",
        "mortuary_service"
    ],
    "senior_living": [
        "retirement_home",
        "assisted_living_facility",
        "senior_citizen_service",
        "memory_care_facility"
    ],
    "hospice": ["hospice"],
    "genealogy": ["genealogist"],
    "memorial_resource": [
        "cemetery",
        "memorial_park",
        "memorial_site"
    ]
}

def discover(state, bounds, category, limit=25, offset=0):
    state = state.strip().upper()

    if state not in (
        "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS "
        "KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY "
        "NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV "
        "WI WY DC"
    ).split():
        raise ValueError("Invalid state")

    if category not in CATEGORIES:
        raise ValueError("Invalid organization category")

    if not 1 <= limit <= 25:
        raise ValueError("Invalid batch limit")

    if not isinstance(offset, int) or offset < 0:
        raise ValueError('Invalid research offset')

    west, south, east, north = bounds
    categories = CATEGORIES[category]
    placeholders = ", ".join("?" for _ in categories)

    db = duckdb.connect()

    try:
        db.execute("LOAD httpfs")
        db.execute("SET s3_region='us-west-2'")

        query = f"""
        SELECT
            id AS sourceId,
            names.primary AS organizationName,
            taxonomy.primary AS sourceCategory,
            addresses[1].freeform AS street,
            addresses[1].locality AS city,
            addresses[1].postcode AS zip,
            phones[1] AS phone,
            websites[1] AS websiteUrl,
            confidence,
            to_json(sources) AS provenance
        FROM read_parquet(
            's3://overturemaps-us-west-2/release/{RELEASE}/theme=places/type=place/*'
        )
        WHERE bbox.xmin BETWEEN ? AND ?
          AND bbox.ymin BETWEEN ? AND ?
          AND addresses[1].country = 'US'
          AND addresses[1].region IN (?, ?)
          AND taxonomy.primary IN ({placeholders})
          AND id IS NOT NULL
          AND NULLIF(TRIM(names.primary), '') IS NOT NULL
        ORDER BY id
        LIMIT ? OFFSET ?
        """

        result = db.execute(query, [
            west, east, south, north,
            state, "US-" + state,
            *categories, limit, offset
        ])

        columns = [item[0] for item in result.description]
        records = [
            dict(zip(columns, row))
            for row in result.fetchall()
        ]

        for record in records:
            record["state"] = state
            record["country"] = "US"
            record["organizationType"] = category
            record["discoveryMethod"] = "overture_maps"
            record["sourceRelease"] = RELEASE

        return records

    finally:
        db.close()

if __name__ == "__main__":
    parser = argparse.ArgumentParser()

    parser.add_argument("state")
    parser.add_argument("category", choices=CATEGORIES)
    parser.add_argument("--bounds", nargs=4, type=float,
                        required=True)
    parser.add_argument("--limit", type=int, default=25)

    parser.add_argument('--offset', type=int, default=0)

    parser.add_argument('--json', action='store_true')

    args = parser.parse_args()

    records = discover(
        args.state, args.bounds,
        args.category, args.limit, args.offset
    )

    if args.json:
        for record in records:
            provenance = record.get("provenance")
            if isinstance(provenance, str):
                record["provenance"] = json.loads(provenance)

        print(json.dumps(records, default=str))
        raise SystemExit(0)

    print(json.dumps(records[:3], indent=2, default=str))

    print("Records discovered:", len(records))
    print("Unique source IDs:",
          len(set(r["sourceId"] for r in records)))
    print("Records with websites:",
          sum(bool(r["websiteUrl"]) for r in records))
    print("Records with telephone numbers:",
          sum(bool(r["phone"]) for r in records))
    print("Records with source provenance:",
          sum(bool(r["provenance"]) for r in records))
