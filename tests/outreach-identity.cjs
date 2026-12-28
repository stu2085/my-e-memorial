const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const code = ts.transpileModule(fs.readFileSync("lib/outreach/competitor-identity.ts","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText;
const api={}; new Function("exports","require",code)(api,require);
const row=(id,website)=>({item:{value:"http://www.wikidata.org/entity/"+id},website:{value:website}});
(async()=>{
  assert.equal(api.normalizedDomain("WWW.Example.COM"),"example.com");
  for(const invalid of ["127.0.0.1","a","bad.com> }","user@site.com","a..com","-bad.com"])
    assert.equal(api.normalizedDomain(invalid),null);
  assert.throws(()=>api.identityQuery(Array(9).fill("example.com")));
  assert.throws(()=>api.identityQuery(["example.com>"]));
  const q=api.identityQuery(["example.com"]);
  assert.match(q,/<https:\/\/www\.example\.com\/>/);
  assert.match(q,/wdt:P17 wd:Q30/);
  assert.doesNotMatch(q,/P968|email|REGEX/i);
  const domains=["example.com","other.net","unmatched.org"];
  const h=api.parseIdentityHints(domains,{results:{bindings:[row("Q1","https://www.example.com/"),row("Q1","http://example.com"),row("Q2","https://other.net"),row("Q3","http://other.net/"),row("Q4","https://unmatched.org/path")]}});
  assert.deepEqual(h.get("example.com"),{kind:"match",evidenceUrl:"https://www.wikidata.org/wiki/Q1"});
  assert.deepEqual(h.get("other.net"),{kind:"ambiguous"});
  assert.deepEqual(h.get("unmatched.org"),{kind:"no_match"});
  assert.equal(api.identityResult(h.get("example.com"),"now").status,"needs_review");
  assert.equal(api.identityResult(h.get("other.net"),"now").status,"deferred");
  assert.equal(api.identityResult(h.get("unmatched.org"),"now").status,"deferred");
  assert.throws(()=>api.parseIdentityHints(domains,{results:{bindings:Array(201).fill(row("Q1","https://example.com"))}}));
  assert.throws(()=>api.parseIdentityHints(domains,{}));
  const read=await api.lookupIdentityHints(["example.com"],async (url,opts)=>{
    assert.equal(url,api.IDENTITY_ENDPOINT);assert.equal(opts.redirect,"error");
    assert.equal(opts.method,"POST");assert.ok(opts.signal);
    return new Response(JSON.stringify({results:{bindings:[row("Q1","https://example.com")]}}));
  });
  assert.equal(read.get("example.com").kind,"match");
  await assert.rejects(api.lookupIdentityHints(["example.com"],async()=>new Response("",{status:429,headers:{"retry-after":"7200"}})),
    e=>e.reason==="rate_limited"&&Date.parse(e.retryAt)>Date.now()+7000000);
  await assert.rejects(api.lookupIdentityHints(["example.com"],async()=>new Response("no",{status:404})),e=>e.reason==="unavailable");
  await assert.rejects(api.lookupIdentityHints(["example.com"],async()=>new Response("x".repeat(270000))),e=>e.reason==="invalid_response");
  const ranked=api.prioritizeDomains([
    {domain:"single.com",everloved_backlinks:100,forevermissed_backlinks:0},
    {domain:"bothsmall.com",everloved_backlinks:1,forevermissed_backlinks:1},
    {domain:"bothbig.com",everloved_backlinks:3,forevermissed_backlinks:5},
    {domain:"bad.com>"}]);
  assert.deepEqual(ranked.map(row=>row.domain),["bothbig.com","bothsmall.com","single.com"]);
  console.log("Identity source safeguards passed (mocked HTTP).");
  if(process.env.OUTREACH_IDENTITY_LIVE_TEST==="true") {
    // Generic public organizations, not MyEMemorial's prospect database.
    const sample=["loc.gov","npr.org","nytimes.com","aarp.org","afsp.org","nfda.org","findagrave.com","legacy.com"];
    const results=await api.lookupIdentityHints(sample);
    console.log("Public example identity results:",JSON.stringify([...results]));
    console.log("Matches:",[...results.values()].filter(x=>x.kind==="match").length,"of",sample.length);
  }
})().catch(e=>{console.error(e);process.exitCode=1});
