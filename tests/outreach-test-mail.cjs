// No production database or SMTP requests. Run with node tests/outreach-test-mail.cjs.
const ts = require("typescript"), fs = require("node:fs"), assert = require("node:assert/strict"), crypto = require("node:crypto");
const env = {
  VERCEL_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: "mock",
  SUPABASE_SERVICE_ROLE_KEY: "mock", BULKO_WEBHOOK_SECRET: "whsec_mock",
  OUTREACH_SMTP_HOST: "smtp.example.org", OUTREACH_SMTP_USER: "mock",
  OUTREACH_SMTP_PASSWORD: "mock", OUTREACH_SMTP_ENABLED: "false",
  OUTREACH_TEST_GMAIL_ADDRESS: "owner-test@gmail.com",
  OUTREACH_TEST_HOTMAIL_ADDRESS: "owner-test@hotmail.com",
};
let role = "admin", reserve = "reserved", mode = "accepted", sends = [], calls = [];
const db = {
  auth: { getUser: async () => ({ data: { user: {
    id: "actor", email: role === "admin" || role === "unconfirmed" ? "mike@realchoicerealestate.com" : "other@example.org",
    email_confirmed_at: role === "unconfirmed" ? null : "confirmed",
  } } }) },
  rpc: async (name, params) => {
    calls.push([name, params]);
    if (name === "outreach_reserve_test") return {data: reserve};
    assert.equal(name, "outreach_finish_test");
    return {error:null};
  },
  from: () => { throw Error("Test send must not write campaign tables"); },
};
function load(path) {
  const ex = {};
  new Function("exports","require","process",ts.transpileModule(fs.readFileSync(path,"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  }).outputText)(ex, (key) => {
    if(key==="@supabase/supabase-js") return {createClient:()=>db};
    if(key==="next/server") return {NextResponse:Response};
    if(key==="nodemailer") return { createTransport:opts=>({ sendMail:async msg=>{
      assert.equal(opts.requireTLS,true); assert.equal(opts.tls.rejectUnauthorized,true);
      sends.push(msg);
      if(mode==="disconnect") throw Error("timeout");
      return {accepted:mode==="accepted"?[msg.to[0].address]:[]};
    } }) };
    if(key.endsWith("/smtp")) return load("lib/outreach/smtp.ts");
    if(key.endsWith("/test-mail")) return load("lib/outreach/test-mail.ts");
    if(key.endsWith("/model")) return load("app/admin/outreach/model.ts");
    if(key.endsWith("/partners")) return {};
    throw Error("Unexpected module: "+key);
  }, {env});
  return ex;
}
const route=load("app/api/admin/outreach/route.ts");
async function send(values={}, token=true) {
  return route.POST(new Request("https://example.org/api/admin/outreach",{
    method:"POST", headers: token ? {authorization:"Bearer mock"}:{},
    body:JSON.stringify({action:"testSend",recipient:"gmail",requestId:crypto.randomUUID(),...values})
  }));
}
(async()=>{
  assert.equal((await send({},false)).status,401);
  role="other"; assert.equal((await send()).status,403);
  role="unconfirmed"; assert.equal((await send()).status,403);
  role="admin";
  env.VERCEL_ENV="preview"; assert.equal((await send()).status,503);
  env.VERCEL_ENV="production";
  assert.equal((await send({recipient:"stranger@example.org"})).status,503);
  assert.equal((await send({requestId:"bad"})).status,400);
  env.OUTREACH_TEST_HOTMAIL_ADDRESS="wrong@example.org"; assert.equal((await send()).status,503);
  env.OUTREACH_TEST_HOTMAIL_ADDRESS="owner-test@hotmail.com";
  assert.equal(calls.length,0); assert.equal(sends.length,0);
  for(const denied of ["limited","suppressed","not_paused","invalid"]){
    reserve=denied; assert.equal((await send()).status,409);
  }
  assert.equal(sends.length,0); reserve="reserved";
  let id=crypto.randomUUID();
  let res=await send({requestId:id,email:"stranger@example.org",body:"Injected body",subject:"Injected subject"});
  assert.equal(res.status,200); assert.equal((await res.json()).status,"queued");
  assert.equal(sends[0].to[0].address,"owner-test@gmail.com");
  assert.equal(sends[0].messageId,"<"+id+"@outreach.myememorial.com>");
  assert.ok(!sends[0].text.includes("Injected")); assert.ok(!sends[0].subject.includes("Injected"));
  assert.equal(calls.at(-1)[1].outcome,"queued");
  reserve="limited"; assert.equal((await send({requestId:id})).status,409); assert.equal(sends.length,1);
  reserve="reserved"; mode="disconnect";
  res=await send({recipient:"hotmail"}); assert.equal((await res.json()).status,"uncertain");
  assert.equal(sends[1].to[0].address,"owner-test@hotmail.com"); assert.equal(calls.at(-1)[1].outcome,"uncertain");
  mode="rejected"; res=await send(); assert.equal((await res.json()).status,"failed");
  assert.equal(sends.length,3);
  console.log("Admin authorization, allowlist, paused/limited/suppressed gates, immutable test content, submission isolation and outcomes passed");
})().catch(e=>{console.error(e);process.exitCode=1});
