begin;

revoke insert, update, delete
on public.memorials
from public, anon, authenticated;

revoke insert, update, delete
on public.memorial_submissions
from public, anon, authenticated;

commit;
