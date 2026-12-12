BEGIN;

CREATE OR REPLACE FUNCTION public.homepage_recent_memorials()
RETURNS TABLE(
    slug text,
    display_name text,
    birth_date date,
    death_date date,
    featured_photo_url text
)
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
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
      AND m.moderation_removed_at IS NULL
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
$function$;

ALTER POLICY "Public can read memorials"
ON public.memorials
USING (
    (
        is_published IS TRUE
        AND is_draft IS FALSE
        AND moderation_removed_at IS NULL
    )
    OR auth.uid() = owner_id
);

ALTER POLICY "Public can view approved memorial submissions"
ON public.memorial_submissions
USING (
    status = 'approved'
    AND EXISTS (
        SELECT 1
        FROM public.memorials m
        WHERE m.id = memorial_submissions.memorial_id
          AND m.is_published IS TRUE
          AND m.is_draft IS FALSE
          AND m.moderation_removed_at IS NULL
    )
);

ALTER POLICY "Public can view videos for published memorials"
ON public.memorial_videos
USING (
    EXISTS (
        SELECT 1
        FROM public.memorials m
        WHERE m.id = memorial_videos.memorial_id
          AND m.is_published IS TRUE
          AND m.is_draft IS FALSE
          AND m.moderation_removed_at IS NULL
    )
);

COMMIT;
