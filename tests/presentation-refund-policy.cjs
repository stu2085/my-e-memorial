// Run against an isolated Postgres instance with @electric-sql/pglite installed.
const { PGlite } = require("@electric-sql/pglite");
const assert = require("node:assert/strict");
const fs = require("node:fs");
(async () => {
  const db = new PGlite();
  try {
    const owner = "00000000-0000-0000-0000-000000000001";
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table memorials(id bigint primary key,owner_id uuid,plan text,payment_status text,
        is_living_preplan boolean,moderation_removed_at timestamptz);
      insert into memorials values(1,'${owner}','basic','paid',false,null);
      create table celebration_presentations(id bigint generated always as identity primary key,
        public_id uuid default gen_random_uuid(), customer_email text, person_name text,birth_date date,
        death_date date,featured_photo_url text,theme text,status text,payment_status text,price_cents int,
        amount_paid_cents int,hosting_days int,edit_token_hash text,contributions_enabled bool,activated_at timestamptz,
        expires_at timestamptz,claimed_by uuid,claimed_at timestamptz,memorial_id bigint unique,
        converted_memorial_id bigint,converted_at timestamptz,offline_backup_status text);
      create table celebration_presentation_items(presentation_id bigint,item_type text,photo_url text,
        storage_path text,mux_asset_id text,mux_playback_id text,caption text,attribution text,
        submitted_by_name text,source text,approval_status text,sort_order int,duration_seconds numeric);
      create table celebration_presentation_music(presentation_id bigint,source_type text,
        source_url text not null,storage_path text,title text,artist text,sort_order int);
      grant all on all tables in schema public to service_role;
    `);
    await db.exec(fs.readFileSync("supabase/migrations/20261216180000_presentation_refund_policy.sql","utf8"));
    const create = (version="2026-12-16", music=[{source_url:"song"}],user=owner) =>
      db.query("select create_acknowledged_presentation($1,$2,$3,$4,now())",[
        JSON.stringify({memorial_id:1,claimed_by:user}),JSON.stringify([{item_type:"photo"},{item_type:"video"}]),
        JSON.stringify(music),version]);
    const records = async table => (await db.query("select * from "+table)).rows.length;
    await db.exec("set role authenticated");
    await assert.rejects(create(),/permission denied/);
    await assert.rejects(records("presentation_refund_acknowledgments"),/permission denied/);
    await db.exec("set role service_role");
    await assert.rejects(create(null),/acknowledgment required/);
    await assert.rejects(create("old"),/acknowledgment required/);
    await assert.rejects(create(undefined,[],null),/no longer eligible/);
    await assert.rejects(create(undefined,[{}]),/not-null/);
    for (const t of ["celebration_presentations","celebration_presentation_items","presentation_refund_acknowledgments"])
      assert.equal(await records(t),0);
    await create();
    await assert.rejects(create(),/duplicate key/);
    assert.equal(await records("celebration_presentation_items"),2);
    assert.equal(await records("celebration_presentation_music"),1);
    await db.exec("delete from celebration_presentations");
    assert.equal(await records("presentation_refund_acknowledgments"),1);
    await db.exec("reset role");
    await db.exec(fs.readFileSync("supabase/migrations/20261216190000_included_presentation_creation.sql","utf8"));
    const included = (music=[], user=owner) => db.query("select create_included_presentation($1,$2,$3)",[
      JSON.stringify({memorial_id:1,claimed_by:user}),JSON.stringify([{item_type:"photo"}]),JSON.stringify(music)]);
    await db.exec("set role authenticated");
    await assert.rejects(included(),/permission denied/);
    await assert.rejects(records("included_presentation_creations"),/permission denied/);
    await db.exec("set role service_role");
    await assert.rejects(included([],null),/no longer eligible/);
    await assert.rejects(included([{}]),/not-null/);
    assert.equal(await records("included_presentation_creations"),0);
    await included();
    await assert.rejects(included(),/duplicate key/);
    assert.equal(await records("included_presentation_creations"),1);
    assert.equal(await records("presentation_refund_acknowledgments"),1);
    console.log("PASS creation without a new acknowledgment, previous records preserved");
    console.log("PASS consent, authorization, rollback, duplicate creation and retention");
  } finally { await db.close(); }
})().catch(e=>{console.error(e.message,e.where);process.exitCode=1;});
