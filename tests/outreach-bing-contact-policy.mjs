import assert from "node:assert/strict";
import {checkBingSource,bingCanonicalRedirect,classifyBingCountries,normalizeUSRegion,classifyOrganization} from "../lib/outreach/bing-contact-policy.ts";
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
r=await run(page(policy,"Our site is public."));assert.equal(r.outcome,"verified");assert.deepEqual(calls,[root,policy,contact]);
r=await run(page(policy,"Automated access is prohibited. "+good.text));assert.equal(r.outcome,"policy_hold");assert.deepEqual(calls,[root,policy]);
r=await run(good,page(root,"Fixture",[],[identity]));assert.equal(r.outcome,"no_published_contact");assert.deepEqual(calls,[root]);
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
[www+"terms-of-use",page(www+"terms-of-use",good.text)],[contact,page(www+"contact","General inquiries office@fixture.org")]
]).get(u)||null,{ever:1,forever:0});
assert.equal(canon.outcome,"verified");assert.equal(canon.prospect.website,www);
console.log("Canonical redirect allowlist and preserved permission tests passed.");

assert.equal(classifyBingCountries(["TW"]),"outside_us");
assert.equal(classifyBingCountries(["Taiwan"]),"outside_us");
assert.equal(classifyBingCountries(["US","Taiwan"]),"mixed");
assert.equal(classifyBingCountries([]),"unknown");
assert.equal(classifyBingCountries(["unknown"]),"unknown");
assert.equal(classifyBingCountries(["United States of America"]),"us");
assert.equal(normalizeUSRegion("Pennsylvania"),"PA");
assert.equal(normalizeUSRegion("Taipei"),"");
r=await run(good,{...page(root,"Foreign organization",[policy,contact]),geography:"outside_us"});
assert.equal(r.outcome,"invalid_source");assert.deepEqual(calls,[root]);assert.equal(r.geography,"outside_us");
r=await run(good,{...page(root,"Unknown location",[policy,contact]),geography:"unknown",facebookUrl:"https://www.facebook.com/fixture"});
assert.equal(r.outcome,"identity_unconfirmed");assert.equal(r.geography,"unknown");
r=await run(page(policy,"Our site is public."),{...page(root,"Fixture",[policy,contact],[identity]),geography:"us",facebookUrl:"https://www.facebook.com/fixture"});
assert.equal(r.outcome,"verified");assert.equal(r.geography,"us");
r=await run(good,{...page(root,"General inquiries office@fixture.org",[policy,contact],[identity]),geography:"us"},page(contact,"No mailbox"));
assert.equal(r.outcome,"verified");assert.equal(r.evidence.contact_url,root);assert.equal(r.prospect.source,r.evidence.identity_url);assert.equal(r.prospect.evidence,r.evidence.relevance_url);
r=await run(good,{...page(root,"Mixed locations",[policy,contact],[identity]),geography:"mixed"},page(contact,"Office email: office@fixture.org"));
assert.equal(r.outcome,"identity_unconfirmed");assert.equal(r.geography,"mixed");
console.log("PASS: confirmed foreign excluded before contact discovery, unknown/mixed location held, US location retained, authorized homepage fallback.");

assert.equal(classifyOrganization(["Organization"],"Acme Corporation").relevance,"unknown");
assert.equal(classifyOrganization(["NewsMediaOrganization"],"Funeral news").relevance,"unrelated");
assert.equal(classifyOrganization(["AutoDealer"],"Acme Motors").relevance,"unrelated");
assert.equal(classifyOrganization(["LocalBusiness"],"Funeral Home Video Production").relevance,"unknown");
assert.equal(classifyOrganization(["Article"],"Funeral Home Guide").relevance,"unknown");
assert.equal(classifyOrganization(["Organization"],"West County Genealogical Society").category,"genealogy");
assert.equal(classifyOrganization(["LocalBusiness"],"Smith Funeral Home").category,"funeral_home");
assert.equal(classifyOrganization(["FuneralHome"],"Smith Family").category,"funeral_home");
r=await run(good,{...page(root,"Generic corporation",[policy,contact],[]),geography:"us",relevance:"unknown"});
assert.equal(r.outcome,"identity_unconfirmed");assert.deepEqual(calls,[root]);assert.equal(r.relevance,"unknown");
r=await run(good,{...page(root,"Restaurant",[policy,contact],[]),geography:"us",relevance:"unrelated"});
assert.equal(r.outcome,"invalid_source");assert.deepEqual(calls,[root]);assert.equal(r.relevance,"unrelated");
r=await run(page(policy,"No affirmative permission"),{...page(root,"Fixture Funeral Home",[policy,contact],[identity]),geography:"us",relevance:"relevant"});
assert.equal(r.outcome,"verified");assert.equal(r.identityConfirmed,true);
console.log("PASS: positive category evidence precedes contact access; generic organizations, articles and unrelated companies cannot qualify.");

r=await run(good,page(root,"Fixture Funeral Home. General inquiries office@fixture.org",[],[identity]));
assert.equal(r.outcome,"verified");assert.equal(r.evidence.email,"office@fixture.org");assert.match(r.evidence.basis,/No affirmative consent claimed/);
r=await run(null);assert.equal(r.outcome,"policy_hold");assert.deepEqual(calls,[root,policy]);
r=await run(page(policy,"The website is for personal use only."));assert.equal(r.outcome,"policy_hold");
r=await run(page(policy,"You shall not use this website for commercial purposes."));assert.equal(r.outcome,"policy_hold");
r=await run(good,page(root,"Fixture Funeral Home",["https://external.example/terms"],[identity]));assert.equal(r.outcome,"policy_hold");assert.deepEqual(calls,[root]);
r=await run(good,undefined,{...page(contact,"Office email: office@fixture.org"),policyLinks:[root+"privacy-policy"]});assert.equal(r.outcome,"policy_hold");assert.deepEqual(calls,[root,policy,contact,root+"privacy-policy"]);
r=await run(good,undefined,page(contact,"No solicitation. Office email: office@fixture.org"));assert.equal(r.outcome,"policy_hold");
r=await run(good,undefined,page(contact,"Office email: office@fixture.org"));assert.equal(r.outcome,"verified");
console.log("PASS: absent/silent terms accepted, unavailable or prohibitive policies held, contact-page policies checked.");
