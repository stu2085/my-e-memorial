BEGIN;

ALTER TABLE public.outreach_research_candidates
    ADD COLUMN IF NOT EXISTS qualification_result jsonb,
    ADD COLUMN IF NOT EXISTS qualification_assessed_at timestamptz;

ALTER TABLE public.outreach_research_candidates
    ADD CONSTRAINT outreach_qualification_result_object
    CHECK (
        qualification_result IS NULL
        OR jsonb_typeof(qualification_result) = 'object'
    );

COMMIT;
