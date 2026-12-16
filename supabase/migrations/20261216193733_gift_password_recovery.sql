BEGIN;

CREATE TABLE public.gift_password_recovery (
    user_id uuid PRIMARY KEY
        REFERENCES auth.users(id) ON DELETE CASCADE,
    gift_id uuid NOT NULL
        REFERENCES public.memorial_gifts(id) ON DELETE CASCADE,
    requested_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.gift_password_recovery
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.gift_password_recovery
    FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
    ON TABLE public.gift_password_recovery
    TO service_role;

CREATE INDEX gift_password_recovery_requested_at_idx
    ON public.gift_password_recovery (requested_at);

CREATE SCHEMA IF NOT EXISTS gift_recovery_private;

REVOKE ALL ON SCHEMA gift_recovery_private
    FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA gift_recovery_private
    TO service_role;

CREATE FUNCTION gift_recovery_private.record_request(
    p_email text,
    p_token text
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
        user_id, gift_id, requested_at
    )
    SELECT u.id, g.id, now()
    FROM auth.users u
    JOIN public.memorial_gifts g
        ON lower(g.recipient_email) = lower(u.email)
    WHERE lower(u.email) = lower(trim(p_email))
        AND u.email_confirmed_at IS NOT NULL
        AND g.claim_token = p_token
        AND g.refunded_at IS NULL
        AND g.memorial_id IS NULL
        AND g.entitlement_used_at IS NULL
        AND (g.expires_at IS NULL OR g.expires_at > now())
        AND (g.delivery_at IS NULL OR g.delivery_at <= now())
        AND (
            (g.status = 'purchased' AND g.claimed_at IS NULL)
            OR
            (g.status = 'claimed' AND g.claimed_by = u.id)
        )
    ON CONFLICT (user_id)
    DO UPDATE SET
        gift_id = EXCLUDED.gift_id,
        requested_at = EXCLUDED.requested_at;
END;
$$;

REVOKE ALL ON FUNCTION
    gift_recovery_private.record_request(text, text)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    gift_recovery_private.record_request(text, text)
    TO service_role;

CREATE FUNCTION public.record_gift_password_recovery(
    p_email text,
    p_token text
)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT gift_recovery_private.record_request(
        p_email, p_token
    );
$$;

REVOKE ALL ON FUNCTION
    public.record_gift_password_recovery(text, text)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.record_gift_password_recovery(text, text)
    TO service_role;

COMMIT;
