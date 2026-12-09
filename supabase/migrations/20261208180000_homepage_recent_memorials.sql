BEGIN;

ALTER TABLE public.memorials
ADD COLUMN IF NOT EXISTS exclude_from_homepage
boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.homepage_recent_memorials()
RETURNS TABLE (
    slug text,
    display_name text,
    birth_date date,
    death_date date,
    featured_photo_url text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT
        m.slug,
        COALESCE(
            NULLIF(TRIM(m.full_name), ''),
            NULLIF(TRIM(CONCAT_WS(' ',
                m.first_name,
                m.middle_name,
                m.last_name
            )), ''),
            'MyEMemorial'
        ),
        m.birth_date,
        m.death_date,
        m.featured_photo_url
    FROM public.memorials AS m
    WHERE m.is_published IS TRUE
      AND m.is_draft IS FALSE
      AND m.is_living_preplan IS FALSE
      AND m.exclude_from_homepage IS FALSE
      AND NULLIF(TRIM(m.slug), '') IS NOT NULL
      AND NULLIF(TRIM(m.featured_photo_url), '') IS NOT NULL
      AND m.slug <> 'daniel-james-whitmore'
      AND m.slug !~* '^(test|sample)([-_]|$)'
    ORDER BY
        COALESCE(m.published_at, m.created_at)
            DESC NULLS LAST,
        m.id DESC
    LIMIT 3;
$$;

REVOKE ALL ON FUNCTION
    public.homepage_recent_memorials()
    FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
    public.homepage_recent_memorials()
    TO anon, authenticated;

COMMIT;