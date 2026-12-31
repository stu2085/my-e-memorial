// Run from repo root: node tests/outreach-indexed-search.cjs
const assert=require("node:assert/strict");
const fs=require("node:fs"),ts=require("typescript");
const mod={}; const source=fs.readFileSync("lib/outreach/indexed-search.ts","utf8");
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
new Function("exports",code)(mod);
const domain="fixture-funeral.org",url="https://"+domain+"/contact";
const raw=(text,source=url,title="Contact us")=>({results:[{url:source,title,text}]});
(async()=>{
assert.deepEqual(mod.extractIndexedLead(domain,raw("General business email: contactus@"+domain)),{outcome:"lead_needs_verification",mailbox:"contactus@"+domain,source_url:url});
for(const r of [raw("jane.smith@"+domain),raw("info@other.org"),raw("Crisis hotline: info@"+domain),raw("info@"+domain,"https://other.org/contact"),raw("info@"+domain,"https://"+domain+"/obituaries/jane"),raw("Unsolicited marketing prohibited. info@"+domain)])assert.equal(mod.extractIndexedLead(domain,r).outcome,"no_public_role_lead");
assert.equal(mod.extractIndexedLead(domain,raw("info@"+domain+" office@"+domain)).outcome,"ambiguous_lead");
assert.equal(mod.extractIndexedLead(domain,null).outcome,"malformed_response");
let calls=0;
const finding=await mod.searchIndexedContact(domain,"fixture-key",async(input,init)=>{calls++;assert.equal(input,"https://api.exa.ai/search");assert.equal(init.redirect,"error");const b=JSON.parse(init.body);assert.equal(b.type,"lite");assert.equal(b.numResults,5);assert.deepEqual(b.includeDomains,[domain,"www."+domain]);assert.ok(!("maxAgeHours" in b.contents));return Response.json(raw("info@"+domain));});
assert.equal(calls,1);assert.equal(finding.outcome,"lead_needs_verification");
assert.equal((await mod.searchIndexedContact(domain,"fixture-key",async()=>new Response(null,{status:402}))).outcome,"provider_quota");
const row=(d,note=null)=>({domain:d,status:"pending",checked_at:null,everloved_backlinks:1,forevermissed_backlinks:1,research_note:note});
const targets=[row("a-funeral.org"),row("b-funeral.org"),row("held-funeral.org","Permission hold; do not retry"),row("duplicate-funeral.org")];
let searches=[],writes=[],claims=[];
const input={targets,attempts:[],existingDomains:["duplicate-funeral.org"],now:Date.parse("2026-12-31T18:00:00Z"),claim:async v=>{claims.push(v);return v.slot===2;},search:async d=>{searches.push(d);return {outcome:"no_public_role_lead"}},complete:async(id,v)=>{writes.push(v);return true}};
let result=await mod.runIndexedPilot(input);assert.equal(claims.length,2);assert.equal(searches.length,1);assert.equal(writes.length,1);assert.equal(result.unconfirmed,1);assert.equal(result.approvals,0);
assert.ok(claims.every(c=>c.domain!=="held-funeral.org"&&c.domain!=="duplicate-funeral.org"));
result=await mod.runIndexedPilot({...input,attempts:[{domain:"previous.org",outcome:"provider_quota",hour_slot:"2026-12-01T00:00:00Z"}]});assert.equal(result.status,"provider_stop");assert.equal(result.attempted,0);
assert.equal((await mod.runIndexedPilot({...input,claim:async()=>true,complete:async()=>false})).status,"incomplete");
console.log("Indexed search cached-only, role mailbox, quota, claim, permission and confirmation tests passed");
})().catch(e=>{console.error(e);process.exitCode=1;});