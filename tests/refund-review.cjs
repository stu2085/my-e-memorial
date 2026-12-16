// Run with NODE_PATH pointing to a temporary installation of @electric-sql/pglite.
const { PGlite } = require("@electric-sql/pglite");
const assert = require("node:assert/strict");
const fs = require("node:fs");
(async () => {
  const db = new PGlite();
  const owner = "00000000-0000-0000-0000-000000000001";
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create table memorials(id bigint primary key, owner_id uuid, full_name text, slug text,
      plan text, payment_status text, payment_source text, is_published boolean, is_draft boolean, content text);
    create table memorial_gifts(id uuid primary key, stripe_payment_intent_id text, memorial_id bigint,
      plan text, amount_paid integer, amount_refunded integer, refunded_at timestamptz,
      refund_review_required boolean, status text, delivery_retry_at timestamptz, claimed_at timestamptz);
    insert into memorials values(226,'${owner}','Test 226','test','plus','paid','gift',false,true,'keep'),
      (227,'${owner}','Test 227','test2','basic','paid','stripe',true,false,'keep');
    insert into memorial_gifts values(gen_random_uuid(),'gift',226,'basic',4995,4995,now(),true,'refunded',null,now());
    grant select,update on memorials,memorial_gifts to service_role;
  `);
  await db.exec(fs.readFileSync("supabase/migrations/20261216170000_refund_review.sql","utf8"));
  const rows = async (sql, params=[]) => (await db.query(sql,params)).rows;
  const queue = () => rows("select * from memorial_refund_queue order by reference");
  const decide = (row, action) => rows("select resolve_memorial_refund($1,$2,'test reason',$3)",[JSON.stringify(row),action,owner]);
  const sync = async (id, cents) => (await rows(`select sync_memorial_upgrade('pi_${id}','cs_${id}',${id},'basic','plus',2000,${cents},now(),'${owner}') as result`))[0].result;
  await db.exec("set role authenticated");
  await assert.rejects(queue,/permission denied/);
  await assert.rejects(sync(226,0),/permission denied/);
  await db.exec("set role service_role");
  assert.equal(await sync(226,2000),"refunded");
  const [gift,upgrade] = await queue();
  assert.equal(upgrade.can_restore,false);
  await assert.rejects(decide(upgrade,"restore"));
  await decide(gift,"restrict");
  await assert.rejects(decide(upgrade,"retain"));
  await decide((await queue())[0],"restrict");
  await db.exec("select record_gift_refund('gift',4995,true,now())");
  assert.equal(await sync(226,0),"refunded");
  assert.equal((await queue()).length,0);
  assert.deepEqual(await rows("select plan,payment_status,content,is_draft,is_published from memorials where id=226"),
    [{plan:"free",payment_status:"free",content:"keep",is_draft:true,is_published:false}]);
  assert.equal(await sync(227,0),"applied");
  assert.equal(await sync(227,0),"existing");
  await sync(227,500);
  const [partial] = await queue();
  await decide(partial,"retain");
  await assert.rejects(decide(partial,"restrict"));
  await sync(227,2000);
  await sync(227,500);
  const [full] = await queue();
  assert.equal(full.refunded,2000);
  await decide(full,"restore");
  assert.equal(await sync(227,0),"refunded");
  assert.equal((await rows("select plan from memorials where id=227"))[0].plan,"basic");
  assert.equal((await rows("select * from memorial_refund_decisions")).length,4);
  await db.close();
  console.log("Refund review database checks passed");
})().catch(e => { console.error(e.message,e.where,e.position); process.exitCode=1; });
