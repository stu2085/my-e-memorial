INSERT INTO public.outreach_research_sources (
    source_key,
    source_name,
    source_url,
    enabled
)
SELECT
    lower(state_code) || '_hospice',
    'CMS Hospice General Information (' || state_code || ')',
    'https://data.cms.gov/provider-data/dataset/yc9t-dgbk',
    false
FROM regexp_split_to_table(
    'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC',
    ' '
) AS states(state_code)
ON CONFLICT (source_key) DO NOTHING;
