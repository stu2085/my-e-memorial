// No real database, provider, or network. Run with node tests/outreach-dispatch.cjs
const ts = require("typescript"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const env = {
  CRON_SECRET: "mock",
  VERCEL_ENV: "production",
  OUTREACH_SMTP_HOST: "smtp.example.org",
  OUTREACH_SMTP_USER: "mock",
  OUTREACH_SMTP_PASSWORD: "mock",
  NEXT_PUBLIC_SUPABASE_URL: "mock",
  SUPABASE_SERVICE_ROLE_KEY: "mock",
};
let calls = 0,
  sends = 0,
  mode = "normal",
  outcome, heartbeat, healthFailure = false;
const db = {
  rpc: (method, p) => {
    if (method === "outreach_record_worker_health") return { abortSignal: async () => { heartbeat = p; if (healthFailure) throw Error("Telemetry failed"); return {error:null}; } };
    return (async () => {
    calls++;
    if (method === "outreach_finish_dispatch") {
      outcome = p.outcome;
      return { data: true };
    }
    assert.equal(method, "outreach_dispatch");
    if (mode === "paused") return { data: null };
    if (p.reservation === null) return { data: { id: "sample" } };
    return {
      data:
        mode === "cancel"
          ? null
          : {
              id: "sample",
              to: "test@example.org",
              subject: "Approved",
              text: "Mock",
            },
    };
    })();
  },
};
function load(file) {
  const api = {};
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
  new Function("exports", "require", "process", code)(
    api,
    (key) => {
      if (key === "@supabase/supabase-js") return { createClient: () => db };
      if (key === "nodemailer")
        return {
          createTransport: (opts) => ({
            sendMail: async (message) => {
              sends++;
              assert.equal(opts.requireTLS, true);
              assert.equal(message.replyTo, "info@myememorial.com");
              assert.equal(message.to[0].address, "test@example.org");
              if (mode === "disconnect") throw Error("timeout");
              return {
                accepted: mode === "rejected" ? [] : ["test@example.org"],
              };
            },
          }),
        };
      if (key.endsWith("/smtp")) return load("lib/outreach/smtp.ts");
      if (key.endsWith("/worker-health")) return load("lib/outreach/worker-health.ts");
      if (key.endsWith("/dispatch")) return load("lib/outreach/dispatch.ts");
      throw Error("Unexpected module");
    },
    { env },
  );
  return api;
}
async function run() {
  const { GET } = load("app/api/cron/outreach-send/route.ts");
  const req = new Request("https://example.org", {
    headers: { authorization: "Bearer mock" },
  });
  assert.equal((await GET(new Request("https://example.org"))).status, 401);
  assert.equal((await (await GET(req)).json()).status, "disabled");
  assert.equal(calls, 0);
  env.OUTREACH_SMTP_ENABLED = "true";
  env.VERCEL_ENV = "preview";
  assert.equal((await GET(req)).status, 403);
  env.VERCEL_ENV = "production";
  for (const [scenario, expected, count] of [
    ["paused", "idle", 0],
    ["cancel", "cancelled", 0],
    ["normal", "accepted", 1],
    ["disconnect", "uncertain", 2],
    ["rejected", "failed", 3],
  ]) {
    mode = scenario;
    assert.equal((await (await GET(req)).json()).status, expected);
    if (expected !== "idle") assert.equal(outcome, expected);
    assert.equal(heartbeat.worker, "sender");
    assert.equal(heartbeat.result, expected);
    assert.equal(sends, count);
  }
  healthFailure = true;
  mode = "normal";
  assert.equal((await (await GET(req)).json()).status, "accepted");
  assert.equal(sends, 4); // telemetry failure never triggers a resend
  console.log("Mock sender checks passed");
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

