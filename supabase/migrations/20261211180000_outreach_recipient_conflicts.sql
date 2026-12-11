BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS
    outreach_unique_normalized_domain
ON public.outreach_organizations (
    regexp_replace(
        lower(rtrim(trim(website_domain), '.')),
        '^www\.',
        ''
    )
);

CREATE INDEX IF NOT EXISTS
    outreach_suppression_organization_idx
ON public.outreach_suppressions (organization_id)
WHERE organization_id IS NOT NULL;

CREATE OR REPLACE FUNCTION
public.outreach_check_recipient_conflicts(
    p_domain text,
    p_email text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
    v_domain text;
    v_email text;
    v_duplicate_domain boolean;
    v_duplicate_email boolean;
    v_suppressed_email boolean;
    v_suppressed_organization boolean;
    v_existing_correspondence boolean;
BEGIN
    v_domain := regexp_replace(
        lower(rtrim(trim(p_domain), '.')),
        '^www\.',
        ''
    );

    v_email := lower(trim(p_email));

    IF v_domain IS NULL OR v_domain = ''
       OR v_email IS NULL OR v_email = ''
    THEN
        RAISE EXCEPTION 'Domain and email are required';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.outreach_organizations o
        WHERE regexp_replace(
            lower(rtrim(trim(o.website_domain), '.')),
            '^www\.',
            ''
        ) = v_domain
    ) INTO v_duplicate_domain;

    SELECT EXISTS (
        SELECT 1
        FROM public.outreach_organizations o
        WHERE lower(trim(o.contact_email)) = v_email
    ) INTO v_duplicate_email;

    SELECT EXISTS (
        SELECT 1
        FROM public.outreach_suppressions s
        WHERE lower(trim(s.email_address)) = v_email
    ) INTO v_suppressed_email;

    SELECT EXISTS (
        SELECT 1
        FROM public.outreach_suppressions s
        JOIN public.outreach_organizations o
          ON o.id = s.organization_id
        WHERE regexp_replace(
            lower(rtrim(trim(o.website_domain), '.')),
            '^www\.',
            ''
        ) = v_domain
        OR lower(trim(o.contact_email)) = v_email
    ) INTO v_suppressed_organization;

    SELECT EXISTS (
        SELECT 1
        FROM public.outreach_correspondence c
        WHERE c.direction = 'outgoing'
          AND lower(trim(c.to_email)) = v_email
    ) INTO v_existing_correspondence;

    RETURN jsonb_build_object(
        'normalized_domain', v_domain,
        'normalized_email', v_email,
        'duplicate_domain', v_duplicate_domain,
        'duplicate_email', v_duplicate_email,
        'suppressed_email', v_suppressed_email,
        'suppressed_organization',
            v_suppressed_organization,
        'existing_correspondence',
            v_existing_correspondence,
        'blocked',
            v_duplicate_domain
            OR v_duplicate_email
            OR v_suppressed_email
            OR v_suppressed_organization
            OR v_existing_correspondence
    );
END;
$function$;

REVOKE ALL ON FUNCTION
public.outreach_check_recipient_conflicts(text, text)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.outreach_check_recipient_conflicts(text, text)
TO service_role;

COMMIT;
