const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const api = {};
new Function("exports",ts.transpileModule(fs.readFileSync("lib/upgrade-payment.ts","utf8"),{
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(api);

(async () => {
  const session = {
    id:"cs_mock", payment_intent:"pi_mock", payment_status:"paid", amount_total:2120,
    amount_subtotal:2000, currency:"usd", created:1700000000,
    metadata:{ checkoutType:"upgrade", plan:"plus", fromPlan:"basic", toPlan:"plus", memorialId:"226" },
  };
  const charge = {status:"succeeded", amount_captured:2120, currency:"usd", amount_refunded:0};
  const stripe = {
    checkout:{sessions:{list:async ({payment_intent}) => ({data:payment_intent==="pi_mock"?[session]:[]})}},
    paymentIntents:{retrieve:async () => ({status:"succeeded",latest_charge:charge})},
  };
  const calls = [];
  const db = {rpc:async (name,args) => {
    assert.equal(name,"sync_memorial_upgrade");
    calls.push(args);
    return {data:args.p_refunded?"refunded":"applied"};
  }};
  assert.equal(await api.importUpgradeRefund(db,stripe,"pi_other"),false);
  await assert.rejects(api.importUpgradeRefund(db,stripe,"pi_mock"));
  await assert.rejects(api.syncUpgrade(db,stripe,{...session,amount_subtotal:1},"owner"));
  assert.equal(calls.length,0);
  assert.equal(await api.syncUpgrade(db,stripe,session,"owner"),"applied");
  charge.amount_refunded=2120;
  assert.equal(await api.importUpgradeRefund(db,stripe,"pi_mock"),true);
  assert.equal(calls[1].p_owner,null);
  assert.equal(calls[1].p_refunded,2120);
  assert.equal(await api.syncUpgrade(db,stripe,session,"owner"),"refunded");
  console.log("Upgrade checkout and refund checks passed");
})().catch(error=>{ console.error(error); process.exitCode=1; });
