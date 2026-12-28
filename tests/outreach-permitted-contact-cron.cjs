const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
function compile(path,requires={}) {
  const api={};new Function("exports","require",ts.transpileModule(fs.readFileSync(path,"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  }).outputText)(api,name=>requires[name]??require(name));return api;
}
const core=compile("lib/outreach/permitted-contact.ts",{"./backlinks":compile("lib/outreach/backlinks.ts")});
const c={id:"candidate",website_url:"https://example.org",country:"US",status:"needs_review",updated_at:"2026-12-20T12:00:00Z",qualification_result:{reason:"permission_hold"}};
const p={id:"permission",candidate_id:c.id,website_url:c.website_url,page_url:"https://example.org/contact",permission_basis:"written_permission",evidence_url:null,
  review_notes:"Mock written permission",reviewed_at:"2020-01-01T00:00:00Z",expires_at:"2099-01-01T00:00:00Z",
  revoked_at:null,updated_at:"2026-12-20T12:00:00Z"};
const source={enabled:true,exhausted:false,last_run_at:null,updated_at:"2026-12-20T12:00:00Z",next_offset:0};
function harness(options={}) {
  const writes=[],calls=[];let reads=0,network=0,clients=0;
  const db={
    rpc(name){assert.equal(name,"outreach_dashboard_counts");return {abortSignal(){return Promise.resolve({data:{approved_remaining:options.reserve??22}})}}},
    from(table){
      assert.ok(["outreach_settings","outreach_research_sources","outreach_website_permissions","outreach_research_candidates"].includes(table));
      let update,filters=[],single=false;
      const q={select(){return q},update(v){update=v;return q},eq(k,v){filters.push([k,v]);return q},
        is(){return q},gt(){return q},lte(){return q},order(){return q},range(){return q},abortSignal(){return q},
        single(){single=true;return q},maybeSingle(){single=true;return q},
        then(resolve){
          calls.push({table,update,filters});
          if(update){
            writes.push({table,update,filters});
            if(table==="outreach_research_sources")return resolve({data:options.loseClaim&&update.last_run_at?[]:[{}]});
            assert.equal(table,"outreach_research_candidates");
            return resolve(options.writeError?{error:{message:"mock error"}}:{data:options.concurrentChange?[]:[{id:c.id}]});
          }
          if(table==="outreach_settings")return resolve({data:{research_target_reserve:100}});
          if(table==="outreach_research_sources")return resolve({data:options.source===undefined?source:options.source});
          if(table==="outreach_research_candidates")return resolve({data:options.candidate??c});
          if(!single)return resolve({data:options.permissions??[p]});
          reads++;
          return resolve({data:options.revokedBefore&&reads===1||options.revokedDuring&&reads===2?null:p});
        }};
      return q;
    }
  };
  const route=compile("app/api/cron/outreach-research-contact/route.ts",{
    "@supabase/supabase-js":{createClient(){clients++;return db}},
    "../../../../lib/outreach/permitted-contact":{...core,discoverPermittedContact:async()=>{network++;return {outcome:"lead",emails:["info@example.org"],contactPages:[]}}}
  });
  return {run:(auth="Bearer secret")=>route.GET(new Request("https://example.invalid",{headers:{authorization:auth}})),writes,calls,network:()=>network,clients:()=>clients};
}
const keys=["CRON_SECRET","VERCEL_ENV","MYEM_OUTREACH_CONTACT_ENABLED","NEXT_PUBLIC_SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY"];
const saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
(async()=>{
  Object.assign(process.env,{CRON_SECRET:"secret",VERCEL_ENV:"production",MYEM_OUTREACH_CONTACT_ENABLED:"true",
    NEXT_PUBLIC_SUPABASE_URL:"https://example.invalid",SUPABASE_SERVICE_ROLE_KEY:"fake"});
  let h=harness();assert.equal((await h.run("wrong")).status,401);assert.equal(h.clients(),0);
  process.env.VERCEL_ENV="preview";assert.equal((await h.run()).status,403);
  process.env.VERCEL_ENV="production";process.env.MYEM_OUTREACH_CONTACT_ENABLED="false";
  assert.equal((await (await h.run()).json()).status,"disabled");assert.equal(h.clients(),0);
  process.env.MYEM_OUTREACH_CONTACT_ENABLED="true";
  h=harness({source:null});assert.equal((await (await h.run()).json()).status,"source_disabled");assert.equal(h.network(),0);
  h=harness({reserve:100});assert.equal((await (await h.run()).json()).status,"reserve_full");assert.equal(h.writes.length,0);
  h=harness({loseClaim:true});assert.equal((await (await h.run()).json()).status,"already_claimed");
  h=harness({permissions:[]});assert.equal((await (await h.run()).json()).status,"no_permitted_pages");assert.equal(h.network(),0);
  h=harness({candidate:{...c,country:"CA"}});assert.equal((await (await h.run()).json()).committed,0);assert.equal(h.network(),0);
  h=harness({revokedBefore:true});assert.equal((await (await h.run()).json()).committed,0);assert.equal(h.network(),0);
  h=harness({revokedDuring:true});assert.equal((await (await h.run()).json()).committed,0);assert.equal(h.network(),1);
  h=harness();let info=await (await h.run()).json();
  assert.deepEqual([info.checked,info.committed,info.leads,info.approved,info.emailsSent],[1,1,1,0,0]);
  let write=h.writes.find(w=>w.table==="outreach_research_candidates");
  assert.equal(write.update.qualification_result.reason,"permission_hold");
  assert.equal(write.update.qualification_result.permitted_contact_leads.permission.qualification,"not_verified");
  assert.equal(write.update.status,undefined);assert.equal(write.update.research_attempts,undefined);
  assert.deepEqual(write.filters,[["id",c.id],["status",c.status],["updated_at",c.updated_at]]);
  h=harness({concurrentChange:true});assert.equal((await (await h.run()).json()).committed,0);
  h=harness({writeError:true});assert.equal((await h.run()).status,503);
  console.log("Contact cron safety, permission revocation, reserve, persistence and concurrency tests passed (mocked database and network).");
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{for(const k of keys)saved[k]===undefined?delete process.env[k]:process.env[k]});
