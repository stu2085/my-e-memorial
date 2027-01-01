// Run on Node 24: node --test tests/outreach-contact-verification.mjs
import assert from "node:assert/strict";
import {test} from "node:test";
import {verifyReviewedContact} from "../lib/outreach/contact-verification.ts";
const now=Date.parse("2026-12-31T22:00:00Z"),at=new Date(now-60000).toISOString();
const domain="example-funeral.org",website="https://"+domain+"/",url=website+"contact",email="info@"+domain;
const lead={id:"fixture",domain,outcome:"lead_needs_verification",expected_status:"pending",expected_checked_at:null,source_url:url,mailbox:email,completed_at:at};
const prospect={name:"Example Funeral",category:"funeral_home",state:"PA",city:"Fixture City",website,source:"https://directory-fixture.org/example",evidence:website+"resources",fit:"Synthetic funeral resource test fit",basis:"Synthetic public business contact basis"};
const review={identityConfirmed:true,relevanceConfirmed:true,termsPermitted:true,country:"US",reviewedAt:at,prospect};
const page={status:"ok",url,text:"Official business contact. General office: "+email};
test("only independently reviewed and currently confirmed role contacts can generate an intake",async()=>{
  let calls=0;
  const reader=async(a,b)=>{calls++;assert.equal(a,url);assert.equal(b,website);return page};
  for(const r of [{...review,termsPermitted:false},{...review,identityConfirmed:false},{...review,relevanceConfirmed:false},{...review,country:"CA"},{...review,reviewedAt:"2026-12-01"}]) {
    assert.equal((await verifyReviewedContact(lead,r,reader,now)).status,"held");
  }
  for(const l of [{...lead,outcome:"started"},{...lead,completed_at:"2026-12-01"},{...lead,mailbox:"jane.smith@"+domain},{...lead,mailbox:"info@external.org"},{...lead,source_url:"https://external.org/contact"},{...lead,source_url:website+"obituaries/jane"}]){
    assert.equal((await verifyReviewedContact(l,review,reader,now)).status,"held");
  }
  assert.equal(calls,0,"No page request without all gates");
  const result=await verifyReviewedContact(lead,review,reader,now);
  assert.equal(calls,1);assert.equal(result.status,"ready_for_reviewed_intake");
  assert.equal(result.evidence.email,email);assert.equal(result.evidence.verified,true);assert.equal(result.prospect.checked,true);
  assert.equal(result.leadId,lead.id);
});
test("inaccessible, changed, sensitive, or disallowed contact pages fail closed",async()=>{
  for(const [result,reason] of [
    [{status:"blocked"},"source_policy_hold"],[{status:"unavailable"},"contact_page_unavailable"],
    [{...page,url:website+"about"},"unconfirmed_page"],[{...page,text:"No solicitation. "+email},"source_policy_hold"],
    [{...page,text:"Please call our general office."},"mailbox_not_confirmed"],
    [{...page,text:"prefix"+email},"mailbox_not_confirmed"],
    [{...page,text:"Clinical hotline: "+email},"sensitive_context"],
  ])assert.deepEqual(await verifyReviewedContact(lead,review,async()=>result,now),{status:"held",reason});
  assert.deepEqual(await verifyReviewedContact(lead,review,async()=>{throw Error("network")},now),{status:"held",reason:"contact_page_unavailable"});
});
test("official-site identity and distinct relevant pages are eligible for trusted competitor intake",async()=>{
  const same={...review,prospect:{...prospect,source:url,evidence:url}};
  assert.equal((await verifyReviewedContact(lead,same,async()=>page,now)).status,"ready_for_reviewed_intake");
  assert.equal((await verifyReviewedContact(lead,{...same,prospect:{...same.prospect,category:"memorial_resource",source:website+"about",evidence:website+"resources"}},async()=>page,now)).status,"ready_for_reviewed_intake");
});

test("confirmed business mailboxes can use another domain; named staff retain role checks",async()=>{
  const mailbox="fixture.owner@gmail.com",external={...lead,mailbox};
  const extPage={...page,text:"Official public business address of owner Jane Fixture: "+mailbox};
  const reader=async()=>extPage;
  assert.equal((await verifyReviewedContact(external,review,reader,now)).status,"held");
  const checked={...review,businessContactConfirmed:true,professionalName:"Jane Fixture",professionalTitle:"Owner"};
  const result=await verifyReviewedContact(external,checked,reader,now);
  assert.equal(result.status,"ready_for_reviewed_intake");
  assert.equal(result.evidence.professional_name,"Jane Fixture");
  assert.equal(result.evidence.email,mailbox);
  assert.equal((await verifyReviewedContact(external,{...checked,professionalTitle:"Clinical doctor"},reader,now)).status,"held");
  for(const bad of ["privacy@gmail.com","no-reply@gmail.com","bad..address@gmail.com"])assert.equal((await verifyReviewedContact({...external,mailbox:bad},checked,async()=>({...page,text:bad}),now)).status,"held");
  assert.equal((await verifyReviewedContact(external,checked,async()=>({...page,text:"No solicitation. "+mailbox}),now)).status,"held");
});

import {officialFacebookLink} from "../lib/outreach/facebook-link.ts";
test("retains one observed official Facebook link without fetching Facebook",async()=>{
  const facebookUrl=officialFacebookLink(["https://facebook.com/ExampleBusiness/?ref=website","https://www.facebook.com/examplebusiness","https://facebook.com/sharer.php?u=foo","https://facebook.com.evil.test/page"]);
  assert.equal(facebookUrl,"https://www.facebook.com/examplebusiness");
  assert.equal(officialFacebookLink(["https://facebook.com/one","https://facebook.com/two"]),undefined);
  assert.equal(officialFacebookLink(["https://facebook.com/share/p/abc"]),undefined);
  const result=await verifyReviewedContact(lead,review,async()=>({status:"ok",url,text:"Official contact page without an email",facebookUrl}),now);
  assert.equal(result.status,"held");assert.equal(result.reason,"mailbox_not_confirmed");assert.equal(result.manual_facebook_url,facebookUrl);
});
