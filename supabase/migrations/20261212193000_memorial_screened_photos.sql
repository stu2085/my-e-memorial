begin;

create table public.memorial_screened_photos (
    public_url text primary key,
    owner_id uuid not null,
    memorial_slug text not null,
    upload_source text not null
        check (upload_source in ('owner', 'backup', 'visitor')),
    screened_at timestamptz not null default now()
);

alter table public.memorial_screened_photos
enable row level security;

revoke all on public.memorial_screened_photos
from public, anon, authenticated;

grant select, insert
on public.memorial_screened_photos
to service_role;

commit;
