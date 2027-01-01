alter table public.outreach_bing_contact_attempts add column failure_detail text check (failure_detail is null or length(failure_detail)<=120);
