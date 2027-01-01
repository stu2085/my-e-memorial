import assert from "node:assert/strict";
import {checkBingSource,bingCanonicalRedirect} from "../lib/outreach/bing-contact-policy.ts";
const root="https://fixture.org/",policy=root+"terms-of-use",contact=root+"contact";
const identity={name:"Fixture Funeral Home",category:"funeral_home",city:"Lewiston",state:"ME",website:root};
const page=(url,text,links=[],identities=[])=>({url,text,links,identities});
const good=page(policy,"We permit automated access to publicly available information. We allow reuse of publicly available information.");
let calls=[];
const run=async(p=good,h=page(root,"Fixture Funeral Home",[policy,contact],[identity]),c=page(contact,"General inquiries office@fixture.org"))=>{
 calls=[];
 return checkBingSource(root,async u=>{calls.push(u);return new Map([[root,h],[policy,p],[contact,c]]).get(u)||null;},{ever:2,forever:1});
};
let r=await run();
assert.equal(r.outcome,"verified");assert.equal(r.evidence.email,"office@fixture.org");assert.deepEqual(calls,[root,policy,contact]);
r=await run(page(policy,"Our site is public."));assert.equal(r.outcome,"permission_unconfirmed");assert.deepEqual(calls,[root,policy]);
r=await run(page(policy,"Automated access is prohibited. "+good.text));assert.equal(r.outcome,"policy_hold");assert.deepEqual(calls,[root,policy]);
r=await run(good,page(root,"Fixture",[],[identity]));assert.equal(r.outcome,"permission_unconfirmed");assert.deepEqual(calls,[root]);
r=await run(good,undefined,page(contact,"No business email"));assert.equal(r.outcome,"no_published_contact");
r=await run(good,undefined,page(contact,"office@fixture.org info@fixture.org"));assert.equal(r.outcome,"ambiguous_contact");
r=await run(good,undefined,page(contact,"Patient intake: office@fixture.org"));assert.equal(r.outcome,"no_published_contact");
r=await run(good,page(root,"Fixture",[policy,"https://other.org/contact"],[]));assert.notEqual(r.outcome,"verified");assert.ok(!calls.includes("https://other.org/contact"));
r=await run(good,undefined,page(contact,"Office email: fixtureoffice@gmail.com"));assert.equal(r.outcome,"verified");assert.equal(r.evidence.email,"fixtureoffice@gmail.com");
console.log("Bing-only public contact policy, exact role email, identity, denied access and cross-domain tests passed.");

assert.equal(bingCanonicalRedirect("https://fixture.org/","https://www.fixture.org/","https://fixture.org/"),"https://www.fixture.org/");
assert.equal(bingCanonicalRedirect("https://fixture.org/robots.txt","https://www.fixture.org/robots.txt","https://fixture.org/"),"https://www.fixture.org/robots.txt");
for(const u of ["http://www.fixture.org/","https://evil.org/","https://www.fixture.org/private","https://www.fixture.org/?x=1","https://u@www.fixture.org/","https://www.fixture.org:444/"]) assert.equal(bingCanonicalRedirect(root,u,root),null);
const www="https://www.fixture.org/";
const canon=await checkBingSource(root,async u=>new Map([
[root,page(www,"Fixture",["/terms-of-use","/contact"],[{...identity,website:www}])],
[policy,page(www+"terms-of-use",good.text)],[contact,page(www+"contact","General inquiries office@fixture.org")]
]).get(u)||null,{ever:1,forever:0});
assert.equal(canon.outcome,"verified");assert.equal(canon.prospect.website,www);
console.log("Canonical redirect allowlist and preserved permission tests passed.");
