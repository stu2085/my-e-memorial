BEGIN;

ALTER TABLE public.memorial_gifts
ADD COLUMN entitlement_used_at timestamptz;

UPDATE public.memorial_gifts
SET entitlement_used_at = COALESCE(claimed_at, now())
WHERE memorial_id IS NOT NULL;

CREATE UNIQUE INDEX memorial_gifts_one_per_memorial
ON public.memorial_gifts (memorial_id)
WHERE memorial_id IS NOT NULL;

CREATE FUNCTION public.create_gift_memorial(
    p_gift_token text,
    p_user_id uuid,
    p_user_email text,
    p_memorial jsonb,
    p_video_rows jsonb
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
    g public.memorial_gifts%ROWTYPE;
    new_memorial_id bigint;
    payload jsonb;
    column_names text;
    column_values text;
BEGIN
    SELECT *
    INTO g
    FROM public.memorial_gifts
    WHERE claim_token = p_gift_token
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Gift not found';
    END IF;

    IF p_user_id IS NULL
       OR p_user_email IS NULL
       OR g.claimed_by IS DISTINCT FROM p_user_id
       OR lower(g.recipient_email) IS DISTINCT FROM lower(p_user_email)
       OR g.status IS DISTINCT FROM 'claimed'
       OR g.claimed_at IS NULL THEN
        RAISE EXCEPTION 'Gift access denied';
    END IF;

    IF g.memorial_id IS NOT NULL
       OR g.entitlement_used_at IS NOT NULL THEN
        RAISE EXCEPTION 'Gift has already been used';
    END IF;

    IF g.delivery_at > now()
       OR g.expires_at < now() THEN
        RAISE EXCEPTION 'Gift is not available';
    END IF;

    IF g.plan NOT IN ('basic', 'plus', 'premium') THEN
        RAISE EXCEPTION 'Invalid gift plan';
    END IF;

    IF jsonb_typeof(p_memorial) IS DISTINCT FROM 'object'
       OR jsonb_typeof(p_video_rows) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Invalid memorial data';
    END IF;

    IF (g.gift_type = 'personal') IS DISTINCT FROM
       COALESCE((p_memorial->>'is_living_preplan')::boolean, false) THEN
        RAISE EXCEPTION 'Incorrect memorial type';
    END IF;

    payload := (
        p_memorial - ARRAY[
            'id',
            'ban_status',
            'moderation_removed_at'
        ]
    ) || jsonb_build_object(
        'owner_id', p_user_id,
        'plan', g.plan,
        'payment_status', 'paid',
        'payment_source', 'gift',
        'beta_code_used', NULL,
        'promotion_category', NULL,
        'is_living_preplan', g.gift_type = 'personal',
        'extra_video_minutes', 0
    );

    SELECT
        string_agg(format('%I', a.attname), ', ' ORDER BY a.attnum),
        string_agg(format('r.%I', a.attname), ', ' ORDER BY a.attnum)
    INTO column_names, column_values
    FROM pg_catalog.pg_attribute a
    WHERE a.attrelid = 'public.memorials'::regclass
      AND a.attnum > 0
      AND NOT a.attisdropped
      AND a.attgenerated = ''
      AND a.attidentity = ''
      AND payload ? a.attname;

    EXECUTE format(
        'INSERT INTO public.memorials (%s)
         SELECT %s
         FROM jsonb_populate_record(NULL::public.memorials, $1) AS r
         RETURNING id',
        column_names,
        column_values
    )
    INTO new_memorial_id
    USING payload;

    INSERT INTO public.memorial_videos (
        memorial_id,
        playback_id,
        duration_seconds,
        note,
        sort_order,
        original_filename,
        file_size,
        processing_status
    )
    SELECT
        new_memorial_id,
        v.playback_id,
        v.duration_seconds,
        v.note,
        v.sort_order,
        v.original_filename,
        v.file_size,
        v.processing_status
    FROM jsonb_to_recordset(p_video_rows) AS v(
        playback_id text,
        duration_seconds integer,
        note text,
        sort_order integer,
        original_filename text,
        file_size bigint,
        processing_status text
    );

    UPDATE public.memorial_gifts
    SET memorial_id = new_memorial_id,
        recipient_user_id = p_user_id,
        entitlement_used_at = now(),
        updated_at = now()
    WHERE id = g.id;

    RETURN new_memorial_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_gift_memorial(
    text, uuid, text, jsonb, jsonb
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_gift_memorial(
    text, uuid, text, jsonb, jsonb
) TO service_role;

COMMIT;