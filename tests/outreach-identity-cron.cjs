const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
function compile(path,requires){
  const code=ts.transpileModule(fs.readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const out={};new Function("exports","require",code)(out,name=>requires?.[name]||require(name));return out;
}
const core=compile("lib/outreach/competitor-identity.ts");
const base={source_key:core.IDENTITY_SOURCE,enabled:true,exhausted:false,last_run_at:null,last_error:null,updated_at:"2026-12-01T00:00:00Z",next_offset:0};
const domain={domain:"example.com",status:"pending",checked_at:null,everloved_backlinks:3,forevermissed_backlinks:2};
function harness(options={}){
  const calls=[],writes=[];
  let lookups=0,clients=0;
  const db={
    rpc(name){assert.equal(name,"outreach_dashboard_counts");return chain({data:{approved_remaining:options.reserve===undefined?22:options.reserve}})},
    from(table){
      assert.ok(["outreach_settings","outreach_research_sources","outreach_competitor_domains"].includes(table),"Unexpected table: "+table);
      let update, filters=[];
      const q={select(){return q},update(value){update=value;return q},eq(k,v){filters.push(["eq",k,v]);return q},gt(){return q},lt(){return q},or(){return q},like(){return q},is(k,v){filters.push(["is",k,v]);return q},order(){return q},limit(){return q},abortSignal(){return q},single(){return q},maybeSingle(){return q},then(resolve){
        calls.push({table,update,filters});
        if(update){
          writes.push({table,update,filters});
          if(table==="outreach_research_sources"&&update.last_run_at) return resolve({data:options.loseClaim?[]:[{source_key:core.IDENTITY_SOURCE}]});
          if(table==="outreach_research_sources")return resolve({data:[{source_key:core.IDENTITY_SOURCE}]});
          assert.equal(table,"outreach_competitor_domains");
          return resolve(options.writeError?{error:{message:"simulated"}}:{data:[{domain:domain.domain}]});
        }
        if(table==="outreach_settings")return resolve({data:{research_target_reserve:100}});
        if(table==="outreach_research_sources")return resolve({data:options.source===undefined?base:options.source});
        return resolve({data:filters.some(x=>x[1]==="status"&&x[2]==="pending")&&calls.filter(x=>x.table===table&&!x.update).length===1?[domain]:[]});
      }};
      return q;
    }
  };
  function chain(value){const q={abortSignal(){return q},then(resolve){return resolve(value)}};return q}
  const route=compile("app/api/cron/outreach-research-identity/route.ts",{
    "@supabase/supabase-js":{createClient(){clients++;return db}},
    "../../../../lib/outreach/competitor-identity":{...core,lookupIdentityHints:async list=>{
      lookups++;assert.deepEqual(list,["example.com"]);
      if(options.sourceError)throw new core.IdentitySourceError("rate_limited","2026-12-31T00:00:00.000Z");
      return new Map([["example.com",{kind:"match",evidenceUrl:"https://www.wikidata.org/wiki/Q1"}]]);
    }}
  });
  return {run:(auth="Bearer fake-secret")=>route.GET(new Request("https://example.invalid",{headers:{authorization:auth}})),calls,writes,lookups:()=>lookups,clients:()=>clients};
}
const keys=["CRON_SECRET","VERCEL_ENV","MYEM_OUTREACH_IDENTITY_ENABLED","NEXT_PUBLIC_SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY"];
const saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
(async()=>{
  Object.assign(process.env,{CRON_SECRET:"fake-secret",VERCEL_ENV:"production",
    MYEM_OUTREACH_IDENTITY_ENABLED:"true",NEXT_PUBLIC_SUPABASE_URL:"https://example.invalid",SUPABASE_SERVICE_ROLE_KEY:"fake"});
  let h=harness();assert.equal((await h.run("Bearer wrong")).status,401);assert.equal(h.clients(),0);
  process.env.VERCEL_ENV="preview";assert.equal((await h.run()).status,403);assert.equal(h.clients(),0);
  process.env.VERCEL_ENV="production";process.env.MYEM_OUTREACH_IDENTITY_ENABLED="false";
  assert.equal((await (await h.run()).json()).status,"disabled");assert.equal(h.clients(),0);
  process.env.MYEM_OUTREACH_IDENTITY_ENABLED="true";
  h=harness({source:null});assert.equal((await (await h.run()).json()).status,"source_disabled");assert.equal(h.writes.length,0);
  h=harness({reserve:100});assert.equal((await (await h.run()).json()).status,"reserve_full");assert.equal(h.lookups(),0);
  h=harness({reserve:null});assert.equal((await h.run()).status,503);assert.equal(h.writes.length,0);
  h=harness({source:{...base,last_run_at:new Date().toISOString()}});assert.equal((await (await h.run()).json()).status,"already_claimed");
  h=harness({source:{...base,last_error:"rate_limited until 2099-01-01T00:00:00Z"}});assert.equal((await (await h.run()).json()).status,"source_backoff");
  h=harness({loseClaim:true});assert.equal((await (await h.run()).json()).status,"already_claimed");assert.equal(h.lookups(),0);
  h=harness();let result=await h.run();assert.equal(result.status,200);let info=await result.json();
  assert.deepEqual([info.committed,info.matches,info.reserveAfter,info.emailsSent],[1,1,22,0]);
  const dw=h.writes.find(x=>x.table==="outreach_competitor_domains");
  assert.equal(dw.update.status,"needs_review");assert.deepEqual(dw.filters,[["eq","domain","example.com"],["eq","status","pending"],["is","checked_at",null]]);
  assert.equal(h.writes.at(-1).update.next_offset,1);
  h=harness({sourceError:true});result=await h.run();assert.equal(result.status,503);info=await result.json();assert.equal(info.committed,0);assert.match(h.writes.at(-1).update.last_error,/rate_limited/);assert.equal(h.writes.filter(x=>x.table==="outreach_competitor_domains").length,0);
  h=harness({writeError:true});result=await h.run();assert.equal(result.status,503);assert.equal((await result.json()).committed,0);
  console.log("12 cron safety, reserve, concurrency, persistence and error-path tests passed (no database access).");
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{for(const key of keys)saved[key]===undefined?delete process.env[key]:process.env[key]=saved[key]});
