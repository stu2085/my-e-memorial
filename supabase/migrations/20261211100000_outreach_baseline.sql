-- Outreach baseline reconstructed from production schema export (2026-12-11).
-- Represents original six tables, before the research migrations.
-- For migration replay on a fresh database; DO NOT run on existing production.
-- No recipient records, templates, or private settings data are included.
-- The settings row is initialized using disabled defaults.

CREATE TABLE public.outreach_organizations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_name text NOT NULL,
    organization_type text NOT NULL,
    website_url text NOT NULL,
    website_domain text NOT NULL,
    city text,
    state text,
    country text DEFAULT 'US'::text NOT NULL,
    contact_name text,
    contact_title text,
    contact_email text,
    contact_source_url text,
    contact_verified_at timestamp with time zone,
    resource_page_url text,
    recommended_link text,
    relevance_reason text,
    status text DEFAULT 'candidate'::text NOT NULL,
    followup_due_at timestamp with time zone,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT outreach_organizations_pkey PRIMARY KEY (id),
    CONSTRAINT outreach_organizations_status_check CHECK ((status = ANY (ARRAY['candidate'::text, 'eligible'::text, 'contacted'::text, 'responded'::text, 'interested'::text, 'declined'::text, 'no_response'::text, 'backlink_added'::text, 'suppressed'::text, 'needs_review'::text])))
);
CREATE UNIQUE INDEX outreach_unique_domain ON public.outreach_organizations USING btree (lower(TRIM(BOTH FROM website_domain)));
CREATE UNIQUE INDEX outreach_unique_contact ON public.outreach_organizations USING btree (lower(TRIM(BOTH FROM contact_email))) WHERE (contact_email IS NOT NULL);
ALTER TABLE public.outreach_organizations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.outreach_organizations FROM PUBLIC, anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.outreach_organizations TO service_role;

CREATE TABLE public.outreach_settings (
    id integer NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    daily_new_limit integer DEFAULT 5 NOT NULL,
    followup_days integer DEFAULT 7 NOT NULL,
    max_followups integer DEFAULT 1 NOT NULL,
    weekdays_only boolean DEFAULT true NOT NULL,
    timezone text DEFAULT 'America/New_York'::text NOT NULL,
    sender_email text DEFAULT 'info@myememorial.com'::text NOT NULL,
    target_state text DEFAULT 'PA'::text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    sender_name text DEFAULT 'Mike Stum, Founder'::text NOT NULL,
    business_name text DEFAULT 'MyEMemorial'::text NOT NULL,
    business_tagline text DEFAULT 'Where Life’s Stories Are Told.'::text NOT NULL,
    business_website text DEFAULT 'https://www.myememorial.com'::text NOT NULL,
    business_mailing_address text,
    unsubscribe_footer text DEFAULT 'This is a promotional communication from MyEMemorial. If you prefer not to receive further correspondence, simply reply with “Unsubscribe.”'::text NOT NULL,
    CONSTRAINT outreach_settings_daily_new_limit_check CHECK ((daily_new_limit >= 0)),
    CONSTRAINT outreach_settings_followup_days_check CHECK ((followup_days > 0)),
    CONSTRAINT outreach_settings_id_check CHECK ((id = 1)),
    CONSTRAINT outreach_settings_max_followups_check CHECK (((max_followups >= 0) AND (max_followups <= 1))),
    CONSTRAINT outreach_settings_pkey PRIMARY KEY (id)
);
ALTER TABLE public.outreach_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.outreach_settings FROM PUBLIC, anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.outreach_settings TO service_role;

CREATE TABLE public.outreach_templates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    template_name text NOT NULL,
    organization_type text NOT NULL,
    email_type text NOT NULL,
    subject_template text NOT NULL,
    body_template text NOT NULL,
    approved_at timestamp with time zone,
    active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT outreach_templates_email_type_check CHECK ((email_type = ANY (ARRAY['initial'::text, 'followup'::text]))),
    CONSTRAINT outreach_templates_pkey PRIMARY KEY (id),
    CONSTRAINT outreach_templates_template_name_key UNIQUE (template_name)
);
ALTER TABLE public.outreach_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.outreach_templates FROM PUBLIC, anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.outreach_templates TO service_role;

CREATE TABLE public.outreach_backlinks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    source_url text NOT NULL,
    destination_url text NOT NULL,
    anchor_text text,
    link_attribute text,
    status text DEFAULT 'unverified'::text NOT NULL,
    first_verified_at timestamp with time zone,
    last_checked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT outreach_backlinks_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.outreach_organizations(id),
    CONSTRAINT outreach_backlinks_pkey PRIMARY KEY (id),
    CONSTRAINT outreach_backlinks_source_url_destination_url_key UNIQUE (source_url, destination_url),
    CONSTRAINT outreach_backlinks_status_check CHECK ((status = ANY (ARRAY['unverified'::text, 'active'::text, 'removed'::text, 'inaccessible'::text])))
);
ALTER TABLE public.outreach_backlinks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.outreach_backlinks FROM PUBLIC, anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.outreach_backlinks TO service_role;

CREATE TABLE public.outreach_correspondence (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    template_id uuid,
    direction text NOT NULL,
    email_type text NOT NULL,
    from_email text NOT NULL,
    to_email text NOT NULL,
    subject text,
    body text,
    graph_message_id text,
    conversation_id text,
    status text DEFAULT 'pending'::text NOT NULL,
    response_category text,
    sent_at timestamp with time zone,
    received_at timestamp with time zone,
    error_message text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT outreach_correspondence_direction_check CHECK ((direction = ANY (ARRAY['incoming'::text, 'outgoing'::text]))),
    CONSTRAINT outreach_correspondence_email_type_check CHECK ((email_type = ANY (ARRAY['initial'::text, 'followup'::text, 'reply'::text, 'bounce'::text, 'automatic_reply'::text]))),
    CONSTRAINT outreach_correspondence_graph_message_id_key UNIQUE (graph_message_id),
    CONSTRAINT outreach_correspondence_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.outreach_organizations(id),
    CONSTRAINT outreach_correspondence_pkey PRIMARY KEY (id),
    CONSTRAINT outreach_correspondence_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'sending'::text, 'accepted'::text, 'received'::text, 'failed'::text, 'uncertain'::text, 'cancelled'::text, 'bounced'::text]))),
    CONSTRAINT outreach_correspondence_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.outreach_templates(id)
);
CREATE UNIQUE INDEX outreach_unique_initial_email ON public.outreach_correspondence USING btree (organization_id) WHERE ((direction = 'outgoing'::text) AND (email_type = 'initial'::text));
CREATE UNIQUE INDEX outreach_unique_followup_email ON public.outreach_correspondence USING btree (organization_id) WHERE ((direction = 'outgoing'::text) AND (email_type = 'followup'::text));
ALTER TABLE public.outreach_correspondence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.outreach_correspondence FROM PUBLIC, anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.outreach_correspondence TO service_role;

CREATE TABLE public.outreach_suppressions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email_address text NOT NULL,
    organization_id uuid,
    reason text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT outreach_suppressions_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.outreach_organizations(id),
    CONSTRAINT outreach_suppressions_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX outreach_unique_suppression ON public.outreach_suppressions USING btree (lower(TRIM(BOTH FROM email_address)));
ALTER TABLE public.outreach_suppressions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.outreach_suppressions FROM PUBLIC, anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.outreach_suppressions TO service_role;

INSERT INTO public.outreach_settings (id) VALUES (1);
