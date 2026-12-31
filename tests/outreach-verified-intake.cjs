// Run from repository root: node tests/outreach-verified-intake.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const source=fs.readFileSync("app/api/cron/outreach-research-pilot/route.ts","utf8");
const env={CRON_SECRET:"fixture-secret",VERCEL_ENV:"production",OUTREACH_RESEARCH_PILOT_ENABLED:"true",NEXT_PUBLIC_SUPABASE_URL:"https://example.invalid",SUPABASE_SERVICE_ROLE_KEY:"fixture-not-real"};
Object.assign(process.env,env);
const id="00000000-0000-4000-8000-000000000042";
const site="https://fixture-example.org/";
let payload={id,domain:"fixture-example.org",expected_status:"pending",expected_checked_at:null,prospect:{name:"Fixture",category:"funeral_home",state:"PA",city:"Fixture",website:site,source:"https://identity.example.org/fixture",evidence:site+"resources",fit:"Synthetic test only",basis:"Synthetic test only",checked:true},evidence:{verified:true,terms_checked:true,website:site,email:"contactus@fixture-example.org",contact_url:site+"contact",identity_url:"https://identity.example.org/fixture",relevance_url:site+"resources",basis:"Synthetic test only",fit:"Synthetic test only"}};
let calls=[], failInsert=false, failRead=false;
const row={id,domain:payload.domain,status:"queued",outcome:null,candidate_id:null};
const db={from(table){assert.equal(table,"outreach_verified_intake");return {
  insert(data){calls.push("insert");assert.deepEqual(data,payload);return {abortSignal:async()=>({error:failInsert?{code:"23505"}:null})}},
  select(fields){calls.push("select");assert.ok(!fields.includes("evidence"));assert.ok(!fields.includes("prospect"));return {eq(key,value){assert.equal(key,"id");assert.equal(value,id);return {abortSignal(){return {single:async()=>({error:failRead?{}:null,data:failRead?null:row}),maybeSingle:async()=>({error:null,data:row})}}}}}}
}}};
const mod={};const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
new Function("require","exports",code)((name)=>{if(name==="@supabase/supabase-js")return {createClient:()=>db};if(name.includes("indexed-search"))return {};if(name.includes("research-pilot"))return {runResearchPilot:()=>{throw Error("not tested here")}};throw Error(name);},mod);
const request=(p,token="fixture-secret")=>new Request("https://example.invalid/api/cron/outreach-research-pilot",{method:"POST",headers:{authorization:"Bearer "+token},body:JSON.stringify(p)});
(async()=>{
assert.equal((await mod.POST(request(payload,"bad"))).status,401);assert.deepEqual(calls,[]);
process.env.VERCEL_ENV="preview";assert.equal((await mod.POST(request(payload))).status,403);process.env.VERCEL_ENV="production";
assert.equal((await mod.POST(request({...payload,evidence:{...payload.evidence,verified:false}}))).status,400);
assert.equal((await mod.POST(request({...payload,evidence:{...payload.evidence,contact_url:"https://unrelated-example.org/contact"}}))).status,400);
assert.equal((await mod.POST(request({...payload,unexpected:"value"}))).status,400);
assert.deepEqual(calls,[]);
let res=await mod.POST(request(payload));assert.equal(res.status,202);assert.equal((await res.json()).status,"intake_saved");assert.deepEqual(calls,["insert","select"]);
const original=payload;
const contact=site+"contact";
payload={...original,prospect:{...original.prospect,source:contact,evidence:contact},evidence:{...original.evidence,identity_url:contact,relevance_url:contact}};
calls=[];res=await mod.POST(request(payload));assert.equal(res.status,202);assert.deepEqual(calls,["insert","select"]);
assert.equal((await mod.POST(request({...payload,prospect:{...payload.prospect,category:"memorial_resource"}}))).status,400);
assert.equal((await mod.POST(request({...payload,prospect:{...payload.prospect,source:site+"other"},evidence:{...payload.evidence,identity_url:site+"other"}}))).status,400);
payload=original;
failRead=true;res=await mod.POST(request(payload));assert.equal(res.status,503);assert.equal((await res.json()).status,"intake_unconfirmed");
failInsert=true;calls=[];res=await mod.POST(request(payload));assert.equal(res.status,409);assert.deepEqual(calls,["insert"]);
res=await mod.GET(new Request("https://example.invalid/api/cron/outreach-research-pilot?intake_id="+id,{headers:{authorization:"Bearer fixture-secret"}}));assert.equal(res.status,200);assert.equal((await res.json()).intake.status,"queued");
console.log("Verified intake route checks passed");
})().catch(e=>{console.error(e);process.exitCode=1;});
