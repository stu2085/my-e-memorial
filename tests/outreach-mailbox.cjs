// Standalone, mocked route test. No mailbox, network or database access.
const ts = require("typescript"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const graph = [],
  writes = [],
  checks = [];
let failure = false;
function read(path) {
  const mod = {};
  const compile = ts.transpileModule(fs.readFileSync(path, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const db = {
    from() {
      const statement = {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        not() {
          return this;
        },
        order() {
          return this;
        },
        range() {
          return {
            data: [{ to_email: "contact@example.org", sent_at: "2026-01-01" }],
          };
        },
        single() {
          return { data: { reply_checked_at: null } };
        },
        update(data) {
          checks.push(data);
          return this;
        },
      };
      return statement;
    },
    rpc(name, payload) {
      assert.equal(name, "outreach_receive_reply");
      writes.push(payload);
      return { data: true };
    },
  };
  const env = {
    CRON_SECRET: "test",
    VERCEL_ENV: "production",
    NEXT_PUBLIC_SUPABASE_URL: "demo",
    SUPABASE_SERVICE_ROLE_KEY: "demo",
  };
  const fakeFetch = async (url, opts) => {
    assert.equal(opts.method ?? "GET", "GET");
    graph.push(url);
    if (failure) return new Response(null, { status: 429 });
    const m = (id, email) => ({
      id,
      from: { emailAddress: { address: email } },
      receivedDateTime: "2026-01-02",
    });
    if (url.includes("/messages/"))
      return Response.json({
        subject: "Re: Outreach",
        uniqueBody: { contentType: "text", content: "Unsubscribe" },
      });
    if (url.endsWith("page2"))
      return Response.json({ value: [m("matched", "contact@example.org")] });
    return Response.json({
      value: [m("unrelated", "other@example.org")],
      "@odata.nextLink": "https://graph.microsoft.com/v1.0/page2",
    });
  };
  new Function("exports", "require", "process", "fetch", compile.outputText)(
    mod,
    (name) =>
      name.endsWith("/replies")
        ? read("lib/outreach/replies.ts")
        : { createClient: () => db, getOutreachGraphToken: async () => "mock" },
    { env },
    fakeFetch,
  );
  return mod;
}
async function run() {
  const { GET } = read("app/api/cron/outreach-replies/route.ts");
  const request = () =>
    new Request("https://example.org", {
      headers: { Authorization: "Bearer test" },
    });
  assert.equal((await GET(new Request("https://example.org"))).status, 401);
  assert.equal(graph.length, 0);
  assert.equal((await GET(request())).status, 200);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].category, "unsubscribe");
  assert.equal(writes[0].mid, "matched");
  assert.ok(!graph.some((u) => u.includes("unrelated")));
  assert.ok(checks[0].reply_checked_at);
  failure = true;
  assert.equal((await GET(request())).status, 503);
  assert.ok(checks[1].reply_check_failed_at);
  assert.ok(!checks[1].reply_checked_at);
  console.log("Mock mailbox checks passed");
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
