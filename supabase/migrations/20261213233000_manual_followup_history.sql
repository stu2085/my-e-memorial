-- One externally sent email may cover multiple sites. Keep date-only records
-- separate from provider correspondence and never enqueue a second follow-up.
alter table public.outreach_organizations
 add column manual_followup_date date,
 add column manual_followup_group uuid,
 add constraint manual_followup_pair check ((manual_followup_date is null) = (manual_followup_group is null));
