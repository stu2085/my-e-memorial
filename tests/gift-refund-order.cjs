// Run with node tests/gift-refund-order.cjs. No network calls or credentials.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const source = fs.readFileSync(require.resolve("../lib/confirm-gift-payment.ts"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const api = {};
new Function("exports", compiled.outputText)(api);

const session = { id: "cs_test", payment_intent: "pi_test", amount_total: 4995, currency: "usd" };
function setup() {
  const row = {
    id: "gift", stripe_checkout_session_id: session.id, status: "pending_payment",
    delivery_retry_at: null, amount_refunded: 0,
  };
  const db = {
    from(table) {
      assert.equal(table, "memorial_gifts");
      let fields;
      const matches = [];
      return {
        update(values) { fields = values; return this; },
        eq(key, value) { matches.push([key, value]); return this; },
        select() { return this; },
        async maybeSingle() {
          if (!matches.every(([key, value]) => row[key] === value)) return { data: null };
          Object.assign(row, fields);
          return { data: { id: row.id } };
        },
      };
    },
    async rpc(name, args) {
      assert.equal(name, "record_gift_refund");
      if (row.stripe_payment_intent_id === args.p_payment_intent) {
        row.amount_refunded = Math.max(row.amount_refunded, args.p_amount_refunded);
        if (args.p_full_refund) Object.assign(row, { status: "refunded", delivery_retry_at: null });
      }
      return {};
    },
  };
  const refund = () => db.rpc("record_gift_refund", {
    p_payment_intent: session.payment_intent, p_amount_refunded: 4995, p_full_refund: true,
  });
  const confirm = (amount = 0, duringRead = async () => {}) =>
    api.confirmGiftPayment(db, {
      paymentIntents: {
        async retrieve(id, options) {
          assert.equal(id, row.stripe_payment_intent_id);
          assert.deepEqual(options.expand, ["latest_charge"]);
          assert.equal(row.status, "pending_payment");
          assert.equal(row.delivery_retry_at, null);
          await duringRead();
          return { status: "succeeded", latest_charge: amount === null ? null : {
            status: "succeeded", currency: "usd", amount_captured: 4995,
            amount_refunded: amount, refunded: amount === 4995,
          } };
        },
      },
    }, row.id, session);
  return { row, confirm, refund };
}

(async () => {
  const early = setup();
  await early.refund(); // No payment ID on the gift yet.
  assert.equal(await early.confirm(4995), "refunded");
  assert.equal(await early.confirm(), "already_processed");
  assert.equal(early.row.status, "refunded");
  assert.equal(early.row.delivery_retry_at, null);
  assert.equal(early.row.amount_refunded, 4995);

  const concurrent = setup();
  assert.equal(await concurrent.confirm(0, concurrent.refund), "already_processed");
  assert.equal(concurrent.row.status, "refunded");
  assert.equal(concurrent.row.delivery_retry_at, null);

  const partial = setup();
  assert.equal(await partial.confirm(1000), "activated");
  assert.equal(partial.row.amount_refunded, 1000);
  assert.ok(partial.row.delivery_retry_at);

  const retry = setup();
  await assert.rejects(retry.confirm(0, async () => { throw Error("offline"); }), /offline/);
  await assert.rejects(retry.confirm(null), /Cannot confirm/);
  assert.equal(retry.row.status, "pending_payment");
  assert.equal(retry.row.delivery_retry_at, null);
  assert.equal(await retry.confirm(), "activated");
  assert.equal(await retry.confirm(), "already_processed");
  console.log("PASS early, concurrent and partial refunds, unavailable Stripe, retry and duplicate");
})().catch(error => { console.error(error); process.exitCode = 1; });
