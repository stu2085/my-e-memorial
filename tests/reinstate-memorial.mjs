// From the repository root with @electric-sql/pglite installed, run node tests/reinstate-memorial.mjs.
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const db = new PGlite()
await db.exec(`create role service_role; create role anon; create role authenticated; create role supabase_admin;
create table memorials(id bigint primary key, is_published boolean, is_draft boolean, updated_at timestamptz, story text default 'original');
grant select,update,delete on memorials to service_role;
insert into memorials(id,is_published,is_draft) values(1,true,false),(2,false,true),(3,true,false);`)
for (const name of ['20261212173000_memorial_moderation_lock','20261212180000_preserve_removed_memorials','20261212213000_memorial_publication_consistency']) {
  await db.exec(readFileSync('supabase/migrations/'+name+'.sql','utf8'))
}
const remove = (id,day) => db.exec(`update memorials set is_published=false,is_draft=true,moderation_removed_at='2026-12-${day}' where id=${id}`)
const restore = (id,day,reason='mistake') => db.query(`select reinstate_memorial($1,$2,'11111111-1111-1111-1111-111111111111',$3) as published`,[id,'2026-12-'+day,reason])
await remove(3,12)
await db.exec(readFileSync('supabase/migrations/20261213180000_reinstate_memorial.sql','utf8'))
await db.exec('set role service_role')
await remove(1,13)
await remove(2,13)
for (const sql of ["delete from memorials","update memorials set story='changed'","update memorials set moderation_removed_at=null"]) {
  await assert.rejects(db.exec(sql),/Removed memorial/)
}
for (const role of ['anon','authenticated']) {
  await db.exec('set role '+role)
  await assert.rejects(restore(1,13),/permission denied/)
}
await db.exec('set role service_role')
await assert.rejects(restore(1,13,' '),/reason required/)
for (const id of [1,2,3]) {
  assert.equal((await restore(id,id===3?12:13)).rows[0].published,id===1)
}
await assert.rejects(restore(1,13),/Removal changed/)
assert.equal((await db.query("select count(*)::int n from memorials where moderation_removed_at is null and story='original' and is_published=(id=1) and is_draft=(id<>1)")).rows[0].n,3)
await remove(1,14)
await assert.rejects(restore(1,13),/Removal changed/)
await db.exec('reset role')
assert.equal((await db.query("select count(*)::int n from memorial_admin.removals where reinstated_at is not null and reason='mistake' and reinstated_by='11111111-1111-1111-1111-111111111111'")).rows[0].n,3)
await db.close()
console.log('Reinstatement tests passed')
