const fs = require("node:fs"),
  ts = require("typescript"),
  assert = require("node:assert/strict");
require.extensions[".ts"] = (m, f) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(f, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    f,
  );
const {
  scheduledTime,
  occasions,
  heading,
  suggested,
} = require("../lib/gift-options.ts");
const { transporter } = require("../app/lib/email.ts");
const { deliverGift } = require("../lib/gift-delivery.ts");
const now = new Date("2026-12-15T22:00:00Z");
assert.equal(scheduledTime("2026-12-25", now), "2026-12-25T14:00:00.000Z");
assert.equal(scheduledTime("2027-03-14", now), "2027-03-14T13:00:00.000Z");
for (const date of ["2026-12-15", "2027-12-16", "2027-02-29", "bad"])
  assert.equal(scheduledTime(date, now), null);
const sent = [];
transporter.sendMail = async (m) => {
  sent.push(m);
};
const base = {
  id: "gift",
  delivery_attempts: 0,
  certificate: {
    to: "Mom",
    from: "Michael",
    honor: "Dad",
    occasion: "Christmas",
  },
  plan: "basic",
  amount_paid: 4995,
  recipient_name: "Margaret",
  purchaser_name: "Mike",
  purchaser_email: "buyer@example.com",
  recipient_email: "owner@example.com",
  claim_token: "a".repeat(64),
  redemption_code: "1234567890ABCDEF1234",
  status: "purchased",
  expires_at: null,
  delivery_retry_at: "2001-01-01T00:00:00Z",
};
let row;
const db = {
  from() {
    let ok = true,
      changes;
    return {
      update(v) {
        changes = v;
        return this;
      },
      eq(k, v) {
        ok &&= row[k] === v;
        return this;
      },
      lte(k, v) {
        ok &&= row[k] != null && row[k] <= v;
        return this;
      },
      gt(k, v) {
        ok &&= row[k] > v;
        return this;
      },
      select() {
        return this;
      },
      async maybeSingle() {
        if (!ok) return { data: null };
        Object.assign(row, changes);
        return { data: { ...row } };
      },
    };
  },
};
const run = () => deliverGift(db, base.id);
(async () => {
  for (const living of [false, true])
    for (const occasion of occasions) {
      const c = { ...base.certificate, occasion };
      assert.ok(
        heading(c, living).includes(occasion === "General" ? "For" : occasion),
      );
      assert.equal(suggested(living, c).includes("Dad"), !living);
    }
  row = { ...base, delivery_mode: "print", personal_message: "W".repeat(360) };
  await Promise.all([run(), run()]);
  await run();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, base.purchaser_email);
  assert.equal(sent[0].attachments[0].content.slice(0, 4).toString(), "%PDF");
  sent.length = 0;
  row = {
    ...base,
    delivery_mode: "scheduled",
    delivery_at: "2098-01-01T00:00:00Z",
  };
  await run();
  await run();
  assert.equal(sent.length, 1);
  assert.equal(row.delivery_retry_at, row.delivery_at);
  row.delivery_at = row.delivery_retry_at = base.delivery_retry_at;
  await run();
  await run();
  assert.equal(sent.length, 2);
  assert.equal(sent[1].to, base.recipient_email);
  assert.ok(sent[1].text.includes(base.claim_token));
  sent.length = 0;
  row = { ...base, delivery_mode: "immediate", personal_message: "<b>hi</b>" };
  await run();
  await run();
  assert.equal(sent.length, 2);
  assert.ok(sent[1].html.includes("&lt;b&gt;"));
  for (const changes of [
    { status: "refunded" },
    { delivery_retry_at: null },
    { status: "pending_payment" },
    { status: "claimed" },
  ]) {
    row = { ...base, ...changes };
    await run();
    assert.equal(sent.length, 2);
  }
  row = {
    ...base,
    expires_at: base.delivery_retry_at,
    delivery_mode: "immediate",
    gift_type: "personal",
  };
  await run();
  assert.equal(sent.length, 4);
  for (const message of sent) {
    for (const body of [message.text, message.html]) {
      assert.ok(body.includes("This gift certificate never expires."));
      assert.doesNotMatch(body, /claim (it )?by /i);
    }
  }
  console.log(
    "PASS dates, occasions, PDF attachment, delivery routing, retries and exclusions",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
