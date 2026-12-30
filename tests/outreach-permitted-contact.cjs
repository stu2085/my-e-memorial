const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
function compile(path,extra={}) {
  const api={};
  new Function("exports","require",ts.transpileModule(fs.readFileSync(path,"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true},
  }).outputText)(api,name=>extra[name]??require(name));
  return api;
}
const api=compile("lib/outreach/permitted-contact.ts",{"./backlinks":compile("lib/outreach/backlinks.ts")});
const c={id:"candidate",website_url:"https://example.org/",country:"US",status:"needs_review",updated_at:"2026-12-27T18:00:00Z",qualification_result:null};
const now=Date.parse("2026-12-27T19:00:00Z");
const p={id:"permission",candidate_id:c.id,website_url:c.website_url,page_url:"https://example.org/contact",
  permission_basis:"terms_explicitly_allow",evidence_url:"https://example.org/terms",review_notes:"Reviewed permission for this contact page",
  reviewed_at:"2026-12-26T19:00:00Z",expires_at:"2026-12-28T19:00:00Z",revoked_at:null,updated_at:"2026-12-26T19:00:00Z"};
const html='<p>General office: INFO@example.org</p><a href="mailto:partnerships@example.org">Partnerships</a>'+
  '<a href="/about">About us</a><a href="https://elsewhere.org/contact">Contact us</a>'+
  '<p>Jane <a href="mailto:jane@example.org">Jane</a></p><p>info@elsewhere.org</p>'+
  '<p>Clinical intake: contact@example.org</p><p hidden>admin@example.org</p>'+
  '<form>office@example.org</form><script>marketing@example.org</script>'+
  '<p>notinfo@example.org hello@example.org.evil.org</p><a href="mailto:media@example.org?subject=hello">Media</a>';
(async()=>{
  assert.equal(api.permittedPage(p,c,now).href,p.page_url);
  for(const bad of [{revoked_at:p.reviewed_at},{expires_at:p.reviewed_at},{reviewed_at:p.expires_at},
    {permission_basis:"robots_only"},{candidate_id:"other"},{evidence_url:null},{review_notes:" "},
    {page_url:"https://evil.org/contact"},{page_url:"http://example.org/contact"},{page_url:"https://example.org/contact?private=1"},
    {page_url:"https://user@example.org/contact"},{page_url:"https://127.0.0.1/contact"}])
    assert.equal(api.permittedPage({...p,...bad},c,now),null,JSON.stringify(bad));
  assert.equal(api.permittedPage(p,{...c,country:"CA"},now),null);
  assert.equal(api.permittedPage(p,{...c,status:"processed"},now),null);
  assert.deepEqual(api.extractContactLeads(html,new URL(p.page_url)),{
    outcome:"lead",emails:["info@example.org","partnerships@example.org"],contactPages:["https://example.org/about"]});
  assert.equal(api.extractContactLeads("<div>jane@example.org</div>",new URL(p.page_url)).outcome,"no_business_address");
  let requests=[];
  const dep={now:()=>now,resolve:async()=>["8.8.8.8"],read:async(url,signal,policy,ip)=>{
    assert.equal(ip,"8.8.8.8");assert.ok(signal);requests.push(url.href);return policy?"User-agent: *\nAllow: /":html;
  }};
  assert.equal((await api.discoverPermittedContact({...p,revoked_at:p.reviewed_at},c,dep)).outcome,"permission_required");
  assert.deepEqual(requests,[]);
  assert.equal((await api.discoverPermittedContact(p,c,{...dep,resolve:async()=>["8.8.8.8","127.0.0.1"]})).outcome,"unavailable");
  assert.deepEqual(requests,[]);
  assert.equal((await api.discoverPermittedContact(p,c,{...dep,read:async()=> "User-agent: *\nDisallow: /contact"})).outcome,"blocked");
  assert.equal((await api.discoverPermittedContact(p,c,{...dep,read:async()=> "User-agent: *\nCrawl-delay: 5"})).outcome,"blocked");
  assert.equal((await api.discoverPermittedContact(p,c,dep)).outcome,"lead");
  assert.deepEqual(requests,["https://example.org/robots.txt",p.page_url]);
  assert.equal((await api.discoverPermittedContact(p,c,{...dep,read:async(_,__,policy)=>policy?"":"<title>Access denied</title>"})).outcome,"unavailable");
  console.log("Permitted contact checks passed: scope, expiry/revocation, DNS, robots, safe extraction, no link following.");
})().catch(e=>{console.error(e);process.exitCode=1});
