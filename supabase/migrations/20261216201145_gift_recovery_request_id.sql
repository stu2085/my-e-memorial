BEGIN;

ALTER TABLE public.gift_password_recovery
    ADD COLUMN request_id uuid NOT NULL
    DEFAULT gen_random_uuid();

ALTER TABLE public.gift_password_recovery
    DROP CONSTRAINT gift_password_recovery_pkey;

ALTER TABLE public.gift_password_recovery
    ADD PRIMARY KEY (request_id);

ALTER TABLE public.gift_password_recovery
    ALTER COLUMN request_id DROP DEFAULT;

CREATE INDEX gift_password_recovery_user_id_idx
    ON public.gift_password_recovery (user_id);

DROP FUNCTION public.record_gift_password_recovery(text, text);

DROP FUNCTION gift_recovery_private.record_request(text, text);

CREATE FUNCTION gift_recovery_private.record_request(
    p_email text,
    p_token text,
    p_request_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF current_setting('role', true)
        IS DISTINCT FROM 'service_role'
        OR auth.uid() IS NOT NULL THEN
        RAISE EXCEPTION 'Access denied';
    END IF;

    INSERT INTO public.gift_password_recovery (
        request_id, user_id, gift_id, requested_at
    )
    SELECT p_request_id, u.id, g.id, now()
    FROM auth.users u
    JOIN public.memorial_gifts g
        ON lower(g.recipient_email) = lower(u.email)
    WHERE lower(u.email) = lower(trim(p_email))
        AND u.email_confirmed_at IS NOT NULL
        AND g.claim_token = p_token
        AND g.refunded_at IS NULL
        AND g.memorial_id IS NULL
        AND g.entitlement_used_at IS NULL
        AND g.plan IN ('basic', 'plus', 'premium')
        AND (g.expires_at IS NULL OR g.expires_at > now())
        AND (g.delivery_at IS NULL OR g.delivery_at <= now())
        AND (
            (g.status = 'purchased' AND g.claimed_at IS NULL)
            OR
            (g.status = 'claimed'
                AND g.claimed_by = u.id
                AND g.claimed_at IS NOT NULL)
        )
    ON CONFLICT (request_id) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION
    gift_recovery_private.record_request(text, text, uuid)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    gift_recovery_private.record_request(text, text, uuid)
    TO service_role;

CREATE FUNCTION public.record_gift_password_recovery(
    p_email text,
    p_token text,
    p_request_id uuid
)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT gift_recovery_private.record_request(
        p_email, p_token, p_request_id
    );
$$;

REVOKE ALL ON FUNCTION
    public.record_gift_password_recovery(text, text, uuid)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.record_gift_password_recovery(text, text, uuid)
    TO service_role;

COMMIT;
