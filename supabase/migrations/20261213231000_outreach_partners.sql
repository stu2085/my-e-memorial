-- Independent public directory. No outreach status, contacts or correspondence.
create table public.outreach_partners (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 150),
 city text not null check(length(trim(city)) between 1 and 100),
 state text not null check(state ~ '^[A-Z]{2}$'),
 category text not null check(category in ('funeral_home','hospice','grief_support','senior_living','genealogy','memorial_resource')),
 description text not null check(length(trim(description)) between 1 and 500),
 website text not null check(website ~ '^https://[^/[:space:]@]+/' and length(website)<=2048),
 published boolean not null default false,
 version uuid not null default gen_random_uuid()
);
create unique index outreach_partner_identity on public.outreach_partners(lower(name),lower(city),state);
alter table public.outreach_partners enable row level security;
revoke all on public.outreach_partners from public,anon,authenticated;
grant select(name,city,state,category,description,website,published) on public.outreach_partners to anon,authenticated;
create policy published_directory on public.outreach_partners for select to anon,authenticated using (published);
grant select,insert,update,delete on public.outreach_partners to service_role;
