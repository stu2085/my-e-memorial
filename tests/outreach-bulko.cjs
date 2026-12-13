const ts = require("typescript"),
  fs = require("node:fs"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const env = {
  VERCEL_ENV: "production",
  NEXT_PUBLIC_SUPABASE_URL: "mock",
  SUPABASE_SERVICE_ROLE_KEY: "mock",
};
const route = {},
  calls = [];
const db = {
  rpc: (name, payload) => ({
    abortSignal: async () => {
      assert.equal(name, "outreach_bulko_event");
      calls.push(payload);
      return { error: payload.eid === "retry" };
    },
  }),
};
const src = fs.readFileSync("app/api/outreach/bulko-webhook/route.ts", "utf8");
new Function(
  "exports",
  "require",
  "process",
  ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
)(
  route,
  (key) => (key === "node:crypto" ? crypto : { createClient: () => db }),
  { env },
);
const secret = "whsec_" + crypto.randomUUID(),
  id = crypto.randomUUID();
const base = {
  id: "evt_1",
  type: "delivered",
  data: {
    email: "a@example.org",
    source: "smtp",
    message_id: "<" + id + "@outreach.myememorial.com>",
  },
};
async function send(event = base, offset = 0, alter = false) {
  const t = Math.floor(Date.now() / 1000) + offset;
  const body = JSON.stringify(event, null, 2);
  const mac = crypto
    .createHmac("sha256", secret)
    .update(t + "." + body)
    .digest("hex");
  return (
    await route.POST(
      new Request("https://example.org", {
        method: "POST",
        headers: { "Bulko-Signature": "t=" + t + ",v1=" + mac },
        body: body + (alter ? " " : ""),
      }),
    )
  ).status;
}
async function run() {
  assert.equal(await send(), 503);
  env.BULKO_WEBHOOK_SECRET = secret;
  assert.equal(await send(base, -400), 401);
  assert.equal(await send(base, 400), 401);
  assert.equal(await send(base, 0, true), 401);
  assert.equal(await send({ ...base, data: { source: "campaign" } }), 204);
  assert.equal(calls.length, 0);
  assert.equal(await send(), 204);
  assert.equal(calls[0].mid, id);
  assert.equal(
    await send({
      ...base,
      type: "unsubscribed",
      data: { ...base.data, source: "link" },
    }),
    204,
  );
  assert.equal(calls[1].kind_in, "unsubscribed");
  assert.equal(
    await send({ ...base, data: { ...base.data, test: true } }),
    204,
  );
  assert.equal(calls[2].kind_in, "test");
  assert.equal(calls[2].mid, null);
  assert.equal(await send({ ...base, id: "retry" }), 503);
  console.log("Signed Bulko route checks passed");
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
