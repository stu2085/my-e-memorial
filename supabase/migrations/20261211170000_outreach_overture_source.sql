INSERT INTO public.outreach_research_sources (
    source_key,
    source_name,
    source_url,
    enabled
)
VALUES (
    'pa_overture_funeral_home_2026_11_18_0',
    'Overture Maps - Pennsylvania Funeral Homes - 2026-11-18.0',
    'https://overturemaps.org/',
    false
)
ON CONFLICT (source_key) DO NOTHING;
