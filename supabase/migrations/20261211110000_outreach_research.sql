BEGIN;

ALTER TABLE public.outreach_organizations
    ADD COLUMN IF NOT EXISTS discovery_source_url text,
    ADD COLUMN IF NOT EXISTS discovery_method text,
    ADD COLUMN IF NOT EXISTS discovered_at timestamptz,
    ADD COLUMN IF NOT EXISTS website_verified_at timestamptz,
    ADD COLUMN IF NOT EXISTS last_researched_at timestamptz,
    ADD COLUMN IF NOT EXISTS research_attempts integer
        NOT NULL DEFAULT 0 CHECK (research_attempts >= 0),
    ADD COLUMN IF NOT EXISTS research_error text;

ALTER TABLE public.outreach_settings
    ADD COLUMN IF NOT EXISTS research_enabled boolean
        NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS research_daily_limit integer
        NOT NULL DEFAULT 25 CHECK (research_daily_limit >= 0),
    ADD COLUMN IF NOT EXISTS research_target_reserve integer
        NOT NULL DEFAULT 25 CHECK (research_target_reserve >= 0);

COMMIT;
