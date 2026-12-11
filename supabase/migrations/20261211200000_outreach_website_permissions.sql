CREATE TABLE public.outreach_website_permissions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    candidate_id uuid NOT NULL
        REFERENCES public.outreach_research_candidates(id)
        ON DELETE CASCADE,

    website_url text NOT NULL,
    page_url text NOT NULL,

    permission_basis text NOT NULL
        CHECK (permission_basis IN (
            'terms_explicitly_allow',
            'written_permission',
            'owned_website'
        )),

    evidence_url text,
    review_notes text NOT NULL
        CHECK (length(trim(review_notes)) > 0),

    reviewed_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,

    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CHECK (expires_at > reviewed_at),

    UNIQUE (candidate_id, website_url, page_url)
);

ALTER TABLE public.outreach_website_permissions
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.outreach_website_permissions
    FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE
    ON public.outreach_website_permissions
    TO service_role;
