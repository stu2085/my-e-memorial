BEGIN;

ALTER TABLE public.outreach_research_candidates
    ADD COLUMN IF NOT EXISTS website_url text,
    ADD COLUMN IF NOT EXISTS source_category text,
    ADD COLUMN IF NOT EXISTS source_release text,
    ADD COLUMN IF NOT EXISTS source_provenance jsonb;

CREATE OR REPLACE FUNCTION public.outreach_save_discovery_batch(
    p_source_key text,
    p_expected_offset integer,
    p_batch_limit integer,
    p_records_examined integer,
    p_candidates jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
DECLARE
    v_source public.outreach_research_sources%ROWTYPE;
    v_inserted integer;
    v_next_offset integer;
    v_exhausted boolean;
BEGIN
    IF p_expected_offset IS NULL
       OR p_expected_offset < 0
       OR p_batch_limit IS NULL
       OR p_batch_limit NOT BETWEEN 1 AND 25
       OR p_records_examined IS NULL
       OR p_records_examined NOT BETWEEN 0 AND p_batch_limit
    THEN
        RAISE EXCEPTION 'Invalid discovery batch';
    END IF;

    IF p_candidates IS NULL
       OR jsonb_typeof(p_candidates) <> 'array'
    THEN
        RAISE EXCEPTION 'Invalid candidate data';
    END IF;

    IF jsonb_array_length(p_candidates) > p_records_examined
    THEN
        RAISE EXCEPTION 'Candidate count exceeds records examined';
    END IF;

    SELECT *
    INTO v_source
    FROM public.outreach_research_sources
    WHERE source_key = p_source_key
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Unknown research source';
    END IF;

    IF v_source.exhausted
       OR v_source.next_offset <> p_expected_offset
    THEN
        RAISE EXCEPTION 'Research progress has changed';
    END IF;

    INSERT INTO public.outreach_research_candidates (
        source_key,
        source_record_id,
        organization_name,
        organization_type,
        street,
        city,
        state,
        zip,
        phone,
        country,
        website_url,
        source_category,
        source_release,
        source_provenance
    )
    SELECT
        p_source_key,
        c.source_record_id,
        c.organization_name,
        c.organization_type,
        c.street,
        c.city,
        c.state,
        c.zip,
        c.phone,
        COALESCE(c.country, 'US'),
        NULLIF(TRIM(c.website_url), ''),
        c.source_category,
        c.source_release,
        c.source_provenance
    FROM jsonb_to_recordset(p_candidates) AS c(
        source_record_id text,
        organization_name text,
        organization_type text,
        street text,
        city text,
        state text,
        zip text,
        phone text,
        country text,
        website_url text,
        source_category text,
        source_release text,
        source_provenance jsonb
    )
    ON CONFLICT (source_key, source_record_id)
    DO NOTHING;

    GET DIAGNOSTICS v_inserted = ROW_COUNT;

    v_next_offset := p_expected_offset + p_records_examined;
    v_exhausted := p_records_examined < p_batch_limit;

    UPDATE public.outreach_research_sources
    SET
        next_offset = v_next_offset,
        exhausted = v_exhausted,
        last_run_at = now(),
        last_error = NULL,
        updated_at = now()
    WHERE source_key = p_source_key;

    RETURN jsonb_build_object(
        'records_examined', p_records_examined,
        'candidates_received', jsonb_array_length(p_candidates),
        'candidates_inserted', v_inserted,
        'duplicates_skipped',
            jsonb_array_length(p_candidates) - v_inserted,
        'next_offset', v_next_offset,
        'exhausted', v_exhausted
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.outreach_save_discovery_batch(
    text, integer, integer, integer, jsonb
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.outreach_save_discovery_batch(
    text, integer, integer, integer, jsonb
) TO service_role;

COMMIT;
