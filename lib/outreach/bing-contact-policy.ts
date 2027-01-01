// A source-policy review must precede extracting contact information.
// General robots allowance alone does not authorize collecting or retaining contacts.
export type BingIdentity = {name:string;category:string;city:string;state:string;website:string};
export type BingPage = {url:string; text:string; links:string[]; identities:BingIdentity[]; facebookUrl?:string};
export type BingRead = (url:string)=>Promise<BingPage|null>;
const domain = (raw:string)=>{try{return new URL(raw).hostname.toLowerCase().replace(/^www\./,"");}catch{return "";}};
const blocked = /no[\s.-]+solicit|unsolicited\s+(?:commercial|marketing|advertising|email)|prohibit.{0,120}(?:solicit|marketing|harvest|automat|scrap)|(?:not|never|must not|may not|without (?:our )?(?:prior |written )?permission).{0,120}(?:automat|robot|scrap|extract|harvest|collect|store)|(?:automat|robot|scrap|extract|harvest|collect|store).{0,120}(?:prohibited|forbidden|not permitted|without (?:our )?(?:prior |written )?permission)|access denied|security challenge|captcha|cf-chl-/i;
const affirmative = /(?:automated (?:access|collection|retrieval)|(?:robots|crawlers) (?:may|can) (?:access|collect|retrieve)).{0,160}(?:public(?:ly available)? (?:content|information|data)|public pages).{0,160}(?:permitted|allowed|authorized)|(?:permit|allow|authorize).{0,100}(?:automated (?:access|collection|retrieval)).{0,160}(?:public(?:ly available)? (?:content|information|data)|public pages)/i;
const reuse = /(?:permit|allow|authorize).{0,120}(?:reuse|use|retain|store).{0,120}(?:public(?:ly available)? (?:information|data|content)|business contact)|(?:public(?:ly available)? (?:information|data|content)|business contact).{0,120}(?:may be|can be).{0,60}(?:reused|stored|retained|used)/i;
const role = /^(info|office|admin|administration|marketing|communications|communityrelations|partnerships|outreach|publicrelations|media|contact|contactus|hello|general|business)$/;
const sensitive = /\b(patient|clinical|crisis|emergency|hotline|suicide|medical records|intake|obituary|obituaries|condolence)\b/i;
const category = new Set(["funeral_home","hospice","grief_support","senior_living","genealogy","memorial_resource"]);
const states = /^(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)$/;
const labels=(s:string)=>typeof s==="string"&&s.trim().length>=2&&s.length<=180&&!/[\x00-\x1f\x7f<>@\[\]]/.test(s);
function sameSite(raw:string,root:string) {
  try {const u=new URL(raw,root);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&domain(u.href)===domain(root)?u.href:"";}catch{return "";}
}
const policyPath=(u:string)=>/\/(?:terms(?:-of-(?:use|service))?|terms-and-conditions|acceptable-use(?:-policy)?|legal|website-terms)(?:\/|\.|$)/i.test(new URL(u).pathname);
const contactPath=(u:string)=>/\/(?:contact(?:-us|-locations)?|locations?|about(?:-us)?)(?:\/|\.|$)/i.test(new URL(u).pathname);
type Result = {outcome:string; facebookUrl?:string; prospect?:Record<string,unknown>; evidence?:Record<string,unknown>};
export async function checkBingSource(root:string,read:BingRead,links:{ever:number;forever:number}):Promise<Result>{
  if (!domain(root)||!(links.ever>0||links.forever>0)) return {outcome:"invalid_source"};
  const home=await read(root);
  if(!home||domain(home.url)!==domain(root))return {outcome:"unavailable"};
  if(blocked.test(home.text))return {outcome:"policy_hold"};
  const policies=[...new Set(home.links.map(x=>sameSite(x,root)).filter(x=>x&&policyPath(x)))];
  if(!policies.length||policies.length>2)return {outcome:"permission_unconfirmed",facebookUrl:home.facebookUrl};
  // Separate policy pages are reviewed before a contact page is requested.
  let explicit=false;
  for(const url of policies){
    const policy=await read(url);
    if(!policy||(policy.url!==url&&bingCanonicalRedirect(url,policy.url,root)!==policy.url)||blocked.test(policy.text))return {outcome:"policy_hold"};
    if(affirmative.test(policy.text)&&reuse.test(policy.text))explicit=true;
  }
  if(!explicit)return {outcome:"permission_unconfirmed",facebookUrl:home.facebookUrl};
  const contacts=[...new Set(home.links.map(x=>sameSite(x,root)).filter(x=>x&&contactPath(x)))].sort((a,b)=>Number(/contact/i.test(b))-Number(/contact/i.test(a)));
  const page=contacts.length?await read(contacts[0]):home;
  if(!page||domain(page.url)!==domain(root))return {outcome:"contact_unavailable"};
  if(blocked.test(page.text))return {outcome:"policy_hold"};
  const identities=[...home.identities,...page.identities].filter(x=>labels(x.name)&&labels(x.city)&&category.has(x.category)&&states.test(x.state)&&domain(x.website)===domain(root));
  const unique=new Map(identities.map(x=>[x.name.toLowerCase()+"|"+x.city.toLowerCase()+"|"+x.state,x]));
  if(unique.size!==1)return {outcome:"identity_unconfirmed",facebookUrl:page.facebookUrl||home.facebookUrl};
  const identity=[...unique.values()][0];
  const emails=new Set<string>();
  for(const m of page.text.matchAll(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}/gi)){
    const email=m[0].toLowerCase(),[local,host]=email.split("@"),idx=m.index??0;
    const context=page.text.slice(Math.max(0,idx-100),idx+email.length+100);
    const prefix=page.text.slice(Math.max(0,idx-70),idx);
    const appropriate=!/(patient|clinical|medical|crisis|nursing|billing|therapy|therapist|counsel|physician|doctor|chaplain|emergency|unsubscribe|privacy|postmaster|(^|[._+-])abuse([._+-]|$)|no[._+-]?reply|do[._+-]?not[._+-]?reply)/.test(local);
    const generalLabel=/(?:general (?:inquiries|enquiries|contact)|business (?:inquiries|enquiries|email)|office email|email us|main office)\s*[:\-–]?\s*$/i.test(prefix);
    if(appropriate&&!sensitive.test(context)&&((host===domain(root)&&role.test(local))||generalLabel))emails.add(email);
  }
  if(emails.size!==1)return {outcome:emails.size?"ambiguous_contact":"no_published_contact",facebookUrl:page.facebookUrl||home.facebookUrl};
  const email=[...emails][0],website=new URL("/",home.url).href;
  const basis="Bing competitor backlinks: EverLoved "+links.ever+", ForeverMissed "+links.forever+". Official policy explicitly permits automated access and reuse of public information.";
  const fit="US organization identified through the Bing competitor backlink report and its official website.";
  return {outcome:"verified",prospect:{name:identity.name,category:identity.category,city:identity.city,state:identity.state,website,source:page.url,evidence:page.url,fit,basis,checked:true},evidence:{verified:true,terms_checked:true,website,email,contact_url:page.url,identity_url:page.url,relevance_url:page.url,basis,fit}};
}

// Follow only ordinary HTTPS canonical redirects between the bare domain and
// its www hostname, with exactly the same path. Never follow another domain.
export function bingCanonicalRedirect(from:string,location:string,root:string):string|null {
  try{
    const a=new URL(from),b=new URL(location,a),r=new URL(root);
    const normalized=(x:URL)=>x.hostname.toLowerCase().replace(/^www\./,"");
    const path=(x:URL)=>x.pathname.replace(/\/$/,"")||"/";
    if(b.protocol!=="https:"||b.username||b.password||b.port||b.search||b.hash||normalized(a)!==normalized(r)||normalized(b)!==normalized(r)||path(a)!==path(b)||a.href===b.href)return null;
    return b.href;
  }catch{return null;}
}
