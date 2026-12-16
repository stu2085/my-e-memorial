// Isolated policy test. Requires @electric-sql/pglite.
const { PGlite } = require("@electric-sql/pglite");
const assert = require("node:assert/strict");
const fs = require("node:fs");
(async () => {
  const db = new PGlite();
  try {
    const user = "00000000-0000-0000-0000-000000000001";
    const reason = "A presentation was created for this memorial.";
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth;
      create function auth.uid() returns uuid language sql as $$
        select current_setting('test.uid')::uuid
      $$;
      grant usage on schema auth to authenticated;
    `);
    await db.exec(fs.readFileSync("supabase/migrations/20261216181000_owner_refund_declines.sql","utf8"));
    await db.exec("set role service_role");
    const insert = message => db.query(`insert into owner_refund_declines
      (id,owner_id,memorial_id,actor,reason) values(gen_random_uuid(),$1,12,gen_random_uuid(),$2)`,[user,message]);
    const read = async () => (await db.query("select memorial_id,reason,created_at from owner_refund_declines")).rows;
    await assert.rejects(insert("  "),/check constraint/);
    await insert(reason);
    await db.exec("set role anon");
    await assert.rejects(read(),/permission denied/);
    await db.exec(`set role authenticated; set test.uid='${user}'`);
    assert.equal((await read())[0].reason,reason);
    await assert.rejects(db.query("select actor from owner_refund_declines"),/permission denied/);
    await assert.rejects(insert(reason),/permission denied/);
    await db.exec("set test.uid='00000000-0000-0000-0000-000000000002'");
    assert.equal((await read()).length,0);
    console.log("PASS required reason, owner-only access and private admin identity");
  } finally { await db.close(); }
})().catch(e=>{console.error(e.message,e.where);process.exitCode=1;});
