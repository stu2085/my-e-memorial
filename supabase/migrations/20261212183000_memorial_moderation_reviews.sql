begin;

create table public.memorial_moderation_reviews (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    memorial_scope text not null,
    field_name text not null,
    content_type text not null
        check (content_type in ('text', 'photo')),
    content_hash text not null
        check (content_hash ~ '^[0-9a-f]{64}$'),
    review_text text,
    photo_url text,
    reviewable boolean not null default true,
    created_at timestamptz not null default now(),
    approved_at timestamptz,
    approved_by uuid,
    unique (
        owner_id,
        memorial_scope,
        field_name,
        content_type,
        content_hash
    ),
    check (
        (approved_at is null and approved_by is null)
        or
        (approved_at is not null
         and approved_by is not null
         and reviewable = true)
    )
);

alter table public.memorial_moderation_reviews
enable row level security;

revoke all on public.memorial_moderation_reviews
from public, anon, authenticated;

grant select, insert, update
on public.memorial_moderation_reviews
to service_role;

commit;
