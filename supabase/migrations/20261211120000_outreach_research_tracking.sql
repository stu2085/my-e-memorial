BEGIN;

CREATE TABLE public.outreach_research_sources (
    source_key text PRIMARY KEY,
    source_name text NOT NULL,
    source_url text NOT NULL,
    next_offset integer NOT NULL DEFAULT 0
        CHECK (next_offset >= 0),
    exhausted boolean NOT NULL DEFAULT false,
    enabled boolean NOT NULL DEFAULT false,
    last_run_at timestamptz,
    last_error text,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.outreach_research_candidates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    source_key text NOT NULL
        REFERENCES public.outreach_research_sources(source_key),
    source_record_id text NOT NULL,
    organization_name text NOT NULL,
    organization_type text NOT NULL,
    street text,
    city text,
    state text,
    zip text,
    phone text,
    country text NOT NULL DEFAULT 'US',
    website_url text,
    status text NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'needs_review',
            'processed',
            'rejected'
        )),
    research_attempts integer NOT NULL DEFAULT 0
        CHECK (research_attempts >= 0),
    research_error text,
    discovered_at timestamptz NOT NULL DEFAULT now(),
    last_researched_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (source_key, source_record_id)
);

CREATE INDEX outreach_research_candidates_status_idx
ON public.outreach_research_candidates (status);

ALTER TABLE public.outreach_research_sources
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.outreach_research_candidates
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
    public.outreach_research_sources,
    public.outreach_research_candidates
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON
    public.outreach_research_sources,
    public.outreach_research_candidates
TO service_role;

INSERT INTO public.outreach_research_sources (
    source_key,
    source_name,
    source_url
)
VALUES (
    'pa_senior_living',
    'Pennsylvania Licensed Personal Care Homes',
    'https://data.pa.gov/d/pqf4-d4xn'
);

COMMIT;
