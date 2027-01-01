// Isolated integration test. Node >=22.15. No real provider, DB, or mail calls.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

const domain = "fixture-funeral.org";
const site = "https://" + domain + "/";
const target = {domain,status:"pending",checked_at:null,research_note:null,everloved_backlinks:1,forevermissed_backlinks:1};
const attempts = [];
const intakes = [];
let reserve = 0, searchCalls = 0;
const db = {
  rpc: name => {
    assert.equal(name,"outreach_dashboard_counts");
    return {abortSignal:async()=>({data:{approved_remaining:reserve}})};
  },
  from(table) {
    assert.ok(["outreach_settings","outreach_competitor_domains","outreach_indexed_lead_attempts","outreach_research_candidates","outreach_organizations","outreach_verified_intake"].includes(table), "Unexpected table: "+table);
    let mode="select", value, filters={};
    const query = {
      select(){return query}, eq(k,v){filters[k]=v;return query}, or(){return query},
      limit(){return query}, order(){return query}, abortSignal(){return query},
      insert(v){mode="insert";value=v;return query},
      update(v){mode="update";value=v;return query},
      single:async()=>({data:rows().filter(r=>Object.entries(filters).every(([k,v])=>r[k]===v))[0]??null}),
      then(resolve,reject){return Promise.resolve().then(()=>{
        if(mode==="insert"){
          assert.ok(table==="outreach_indexed_lead_attempts" || table==="outreach_verified_intake");
          (table==="outreach_indexed_lead_attempts"?attempts:intakes).push({...value,...(table==="outreach_indexed_lead_attempts"?{outcome:"started"}:{status:"queued"})});
          return {error:null};
        }
        if(mode==="update"){
          assert.equal(table,"outreach_indexed_lead_attempts");
          const row=attempts.find(r=>r.id===filters.id && r.outcome===filters.outcome);
          assert.ok(row);Object.assign(row,value);return {error:null};
        }
        const data=rows();return {data,count:data.length,error:null};
      }).then(resolve,reject)}
    };
    function rows(){
      switch(table){
        case "outreach_settings":return [{id:1,research_target_reserve:50,auto_approve:true}];
        case "outreach_competitor_domains":return [target];
        case "outreach_indexed_lead_attempts":return attempts;
        case "outreach_verified_intake":return intakes;
        default:return [];
      }
    }
    return query;
  }
};
globalThis.__outreachFixtureDB=db;
registerHooks({resolve(specifier,context,next){
  if(specifier==="@supabase/supabase-js")return {url:"data:text/javascript,export const createClient=()=>globalThis.__outreachFixtureDB",shortCircuit:true};
  if(specifier.endsWith("/outreach/research-pilot")||specifier.endsWith("/outreach/indexed-search"))return next(specifier+".ts",context);
  return next(specifier,context);
}});
const route=await import("../app/api/cron/outreach-research-pilot/route.ts");
const run=()=>route.GET(new Request("https://example.invalid/api/cron/outreach-research-pilot",{headers:{authorization:"Bearer fixture-cron"}}));
const post=payload=>route.POST(new Request("https://example.invalid/api/cron/outreach-research-pilot",{method:"POST",headers:{authorization:"Bearer fixture-cron"},body:JSON.stringify(payload)}));
test("permission and independently reviewed intake stay separate from reserve and discovery",async()=>{
  const oldFetch=globalThis.fetch;
  const flags={CRON_SECRET:"fixture-cron",VERCEL_ENV:"production",OUTREACH_RESEARCH_PILOT_ENABLED:"true",NEXT_PUBLIC_SUPABASE_URL:"https://example.invalid",SUPABASE_SERVICE_ROLE_KEY:"fixture-not-real",OUTREACH_INDEXED_SEARCH_ENABLED:"false",OUTREACH_INDEXED_SEARCH_PERMISSION_CONFIRMED:"false",EXA_API_KEY:"fixture-key"};
  const previous=Object.fromEntries(Object.keys(flags).map(k=>[k,process.env[k]]));
  Object.assign(process.env,flags);
  globalThis.fetch=async (url,options)=>{
    assert.equal(url,"https://api.exa.ai/search");
    assert.equal(JSON.parse(options.body).type,"lite");
    searchCalls++;
    return Response.json({results:[{url:site+"contact",title:"Contact",text:"Business email: info@"+domain}]});
  };
  try {
    assert.equal((await (await run()).json()).indexed.status,"disabled");
    process.env.OUTREACH_INDEXED_SEARCH_ENABLED="true";
    assert.equal((await (await run()).json()).indexed.status,"provider_permission_unconfirmed");
    reserve=51;
    assert.equal((await (await run()).json()).indexed.status,"provider_permission_unconfirmed");
    assert.equal(searchCalls,0);assert.equal(attempts.length,0);
    process.env.OUTREACH_INDEXED_SEARCH_PERMISSION_CONFIRMED="true";
    const result=await (await run()).json();
    assert.equal(result.indexed.leads,1);assert.equal(result.indexed.approvals,0);assert.equal(result.indexed.emailsSent,0);
    assert.equal(searchCalls,1);assert.equal(attempts.length,1);assert.equal(attempts[0].mailbox,"info@"+domain);
    assert.equal(intakes.length,0,"Search must never create verified intake");
    await run();assert.equal(searchCalls,1,"Don't search the same staged domain again");
    const id="00000000-0000-4000-8000-000000000042", identity="https://identity-fixture.org/organization";
    const prospect={name:"Fixture",category:"funeral_home",state:"PA",city:"Fixture",website:site,source:identity,evidence:site+"resources",fit:"Synthetic test only",basis:"Synthetic test only",checked:true};
    const evidence={verified:false,terms_checked:false,website:site,email:attempts[0].mailbox,contact_url:site+"contact",identity_url:identity,relevance_url:site+"resources",basis:"Synthetic test only",fit:"Synthetic test only"};
    const payload={id,domain,expected_status:"pending",expected_checked_at:null,prospect,evidence};
    assert.equal((await post(payload)).status,400);assert.equal(intakes.length,0);
    assert.equal((await post({...payload,evidence:{...evidence,verified:true}})).status,400);assert.equal(intakes.length,0);
    // Simulated trusted reviewer attestation, NOT a claim about a real site.
    assert.equal((await post({...payload,evidence:{...evidence,verified:true,terms_checked:true}})).status,202);
    assert.equal(intakes.length,1);assert.equal(intakes[0].status,"queued");
    const officialProspect={...prospect,category:"memorial_resource",source:site+"about"};
    const officialEvidence={...evidence,verified:true,terms_checked:true,identity_url:officialProspect.source,email:"fixture.owner@gmail.com",professional_name:"Jane Fixture",professional_title:"Owner"};
    assert.equal((await post({...payload,id:"00000000-0000-4000-8000-000000000043",prospect:officialProspect,evidence:officialEvidence})).status,202);
    assert.equal((await post({...payload,id:"00000000-0000-4000-8000-000000000044",prospect:officialProspect,evidence:{...officialEvidence,contact_url:"https://other.invalid/contact"}})).status,400);
    assert.equal(intakes.length,2);
  }finally{
    globalThis.fetch=oldFetch;
    for(const [key,value] of Object.entries(previous))if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
});
