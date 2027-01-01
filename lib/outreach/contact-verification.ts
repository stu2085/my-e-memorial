// Confirm a cached indexed lead against fresh official-page text, with independently
// reviewed source permission, US identity and relevance. Never approve or send here.
type Lead = {
  id: string; domain: string; expected_status: string; expected_checked_at: string|null;
  outcome: string; source_url: string; mailbox: string; completed_at: string;
};
type Prospect = {
  name: string; category: string; state: string; city: string; website: string;
  source: string; evidence: string; fit: string; basis: string;
};
type Review = {
  identityConfirmed: boolean; relevanceConfirmed: boolean; termsPermitted: boolean;
  country: string; reviewedAt: string; prospect: Prospect;
  businessContactConfirmed?: boolean; professionalName?: string; professionalTitle?: string; resourceTitle?: string;
};
type Page = {status:"ok";url:string;text:string;facebookUrl?:string}|{status:"blocked"|"unavailable"};
type Reader = (url:string,website:string)=>Promise<Page>;
const role=/^(info|office|admin|administration|marketing|communications|communityrelations|partnerships|outreach|publicrelations|media|contact|contactus|hello|general|business)$/;
// Nonstandard mailboxes need explicit confirmation of business use, not merely a match.
const validMailbox=(a:string)=>typeof a==="string"&&a===a.toLowerCase()&&/^[a-z0-9][a-z0-9._+%-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(a)&&!a.split("@")[0].includes("..")&&!a.split("@")[0].endsWith(".")&&!/(^|[.])-|-(\.|$)/.test(a.split("@")[1])&&!/(patient|clinical|medical|crisis|nursing|billing|therapy|therapist|counsel|physician|doctor|chaplain|emergency|unsubscribe|privacy|postmaster|(^|[._+-])abuse([._+-]|$)|no[._+-]?reply|do[._+-]?not[._+-]?reply)/.test(a.split("@")[0]);
const professionalTitle=/(website|webmaster|web site|digital|resource|marketing|communications|community relations|community outreach|partnership|public relations|outreach|executive director|chief executive|president|owner|founder|funeral director|administrator|librarian|genealog)/i;
const unsafeTitle=/(clinical|medical|nurs|patient|crisis|counsel|therap|physician|doctor|chaplain|billing)/i;
const validLabel=(s:unknown,min:number,max:number):s is string=>typeof s==="string"&&s.trim().length>=min&&s.trim().length<=max&&!/[\x00-\x1f\x7f<>@\[\]]/.test(s);
const domainPattern=/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const blocked=/no[\s.-]+solicit|unsolicited\s+(?:commercial|marketing|advertising|email)|prohibit.{0,100}(?:solicit|marketing|harvest|automat)|access denied|captcha|security challenge|do not contact|automated access (?:is )?(?:prohibited|forbidden)|cloudflare/i;
const sensitive=/\b(patient|clinical|crisis|emergency|hotline|suicide|medical records|intake|obituary|obituaries|condolence)\b/i;
const state=/^(AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)$/;
const fresh=(value:string,now:number)=>Number.isFinite(Date.parse(value))&&Date.parse(value)<=now&&now-Date.parse(value)<7*86400000;
const nonempty=(v:unknown)=>typeof v==="string"&&!!v.trim();
function host(raw:string){
  if(typeof raw!=="string"||!/^https:\/\/[A-Za-z0-9.-]+\/[^\s@]*$/.test(raw))return "";
  try {const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&raw.length<=1500?u.hostname.toLowerCase().replace(/^www\./,""):"";}
  catch{return "";}
}
function validContact(raw:string,domain:string){
  if(host(raw)!==domain)return false;
  const p=new URL(raw).pathname;
  return !sensitive.test(p)&&(p==="/"||/(?:^|\/)(?:contact(?:-us)?|about(?:-us)?|our-location(?:s)?|locations?)(?:\/|\.|$)/i.test(p));
}
function validStatement(s:string){return typeof s==="string"&&s.trim().length>=20&&s.length<=400&&!/[\x00-\x1f\x7f@]/.test(s);}

export async function verifyReviewedContact(lead:Lead,review:Review,reader:Reader,now=Date.now()){
  const held=(reason:string)=>({status:"held" as const,reason});
  if(!lead||!review||!review.prospect)return held("missing_review");
  if(review.termsPermitted!==true||review.identityConfirmed!==true||review.relevanceConfirmed!==true||review.country!=="US")return held("independent_review_required");
  if(!fresh(review.reviewedAt,now)||!fresh(lead.completed_at,now))return held("stale_review_or_lead");
  const p=review.prospect,d=lead.domain;
  if(lead.outcome!=="lead_needs_verification"||typeof d!=="string"||d.length>253||!domainPattern.test(d)||/\.(invalid|test|example|localhost)$/.test(d)||!["pending","needs_review","deferred"].includes(lead.expected_status))return held("invalid_lead");
  if(!validMailbox(lead.mailbox)||!validContact(lead.source_url,d))return held("invalid_contact");
  const [local,mailDomain]=lead.mailbox.split("@");
  const named=review.professionalName!==undefined||review.professionalTitle!==undefined;
  if((!role.test(local)||mailDomain!==d||named)&&review.businessContactConfirmed!==true)return held("business_contact_review_required");
  if(named&&(!validLabel(review.professionalName,2,120)||!validLabel(review.professionalTitle,3,120)||!professionalTitle.test(review.professionalTitle)||unsafeTitle.test(review.professionalTitle)))return held("invalid_professional_contact");
  if(review.resourceTitle!==undefined&&!validLabel(review.resourceTitle,3,180))return held("invalid_resource_title");
  if(host(p.website)!==d||new URL(p.website).pathname!=="/"||!host(p.source)||host(p.evidence)!==d||!state.test(p.state)||![p.name,p.category,p.city].every(nonempty)||!validStatement(p.fit)||!validStatement(p.basis))return held("invalid_review");
  // Exact matching competitor provenance and current review are checked in the DB.
  let page:Page;
  try{page=await reader(lead.source_url,p.website);}catch{return held("contact_page_unavailable");}
  if(!page)return held("contact_page_unavailable");
  if(page.status!=="ok")return held(page.status==="blocked"?"source_policy_hold":"contact_page_unavailable");
  if(page.url!==lead.source_url||typeof page.text!=="string"||!page.text.trim()||page.text.length>1500000)return held("unconfirmed_page");
  if(blocked.test(page.text))return held("source_policy_hold");
  const matches=[...page.text.matchAll(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}/gi)].filter(m=>m[0].toLowerCase()===lead.mailbox);
  if(!matches.length)return {...held("mailbox_not_confirmed"),...(page.facebookUrl?{manual_facebook_url:page.facebookUrl}:{})};
  if(matches.some(m=>sensitive.test(page.text.slice(Math.max(0,(m.index??0)-100),(m.index??0)+m[0].length+100))))return held("sensitive_context");
  return {status:"ready_for_reviewed_intake" as const,leadId:lead.id,prospect:{...p,checked:true},evidence:{
    verified:true,terms_checked:true,website:p.website,email:lead.mailbox,contact_url:lead.source_url,
    identity_url:p.source,relevance_url:p.evidence,basis:p.basis,fit:p.fit,
    ...(named?{professional_name:review.professionalName!,professional_title:review.professionalTitle!}:{}),
    ...(review.resourceTitle?{resource_title:review.resourceTitle}:{})
  }};
}

// Real reader is only loaded on explicit use; the verifier checks permission and
// identity before it makes any outbound call. Not wired to the cron yet.
export async function verifyReviewedOfficialContact(lead:Lead,review:Review){
  return verifyReviewedContact(lead,review,async (url,website)=>{
    const {readOfficialContact}=await import("./backlinks");
    return readOfficialContact(url,website);
  });
}
