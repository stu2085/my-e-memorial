begin;

create policy "Require screened photograph inserts"
on storage.objects
as restrictive
for insert
to anon, authenticated
with check (
    bucket_id <> 'memorial-photos'
    and not (
        bucket_id = 'memorial-media'
        and name like 'submission-photos/%'
    )
);

create policy "Protect screened photographs from replacement"
on storage.objects
as restrictive
for update
to anon, authenticated
using (
    bucket_id <> 'memorial-photos'
    and not (
        bucket_id = 'memorial-media'
        and name like 'submission-photos/%'
    )
)
with check (
    bucket_id <> 'memorial-photos'
    and not (
        bucket_id = 'memorial-media'
        and name like 'submission-photos/%'
    )
);

create policy "Protect screened photographs from direct deletion"
on storage.objects
as restrictive
for delete
to anon, authenticated
using (
    bucket_id <> 'memorial-photos'
    and not (
        bucket_id = 'memorial-media'
        and name like 'submission-photos/%'
    )
);

commit;
