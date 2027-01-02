// Review visible source policies and access restrictions before extracting business contacts.
// A lack of explicit permission wording is not itself a restriction; do not claim consent.
export type BingLocation = {city:string;state:string};
export type BingBusinessName = {name:string;category:string};
export type BingIdentity = {name:string;category:string;city:string;state:string;website:string};
export type BingGeography = "us" | "outside_us" | "unknown" | "mixed";
export type BingPage = {relevance?:BingRelevance;url:string; text:string; links:string[]; policyLinks?:string[]; identities:BingIdentity[]; businessNames?:BingBusinessName[]; locations?:BingLocation[]; facebookUrl?:string; geography?:BingGeography};
// Classify declared countries. A full US postal address is separate positive
// location evidence; never infer country from a TLD, IP, or a missing country.
const countryCodes = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
const countryNames = new Intl.DisplayNames(["en"],{type:"region",fallback:"none"});
const normalizeCountry = (s:string)=>s.trim().toLowerCase().replace(/\./g,"");
const countryMap = new Map(countryCodes.flatMap(code=>{
  const name=countryNames.of(code);
  return [[code.toLowerCase(),code],...(name?[[normalizeCountry(name),code]]:[])];
}) as [string,string][]);
for(const [name,code] of [["usa","US"],["united states of america","US"],["uk","GB"],["taiwan","TW"],["taiwan, r.o.c.","TW"],["republic of china","TW"]])countryMap.set(normalizeCountry(name),code);
export function classifyBingCountries(countries:string[]):BingGeography {
  const recognized=countries.map(c=>countryMap.get(normalizeCountry(c)));
  if(!recognized.length)return "unknown";
  const us=recognized.includes("US"),foreign=recognized.some(c=>c&&c!=="US");
  if(us&&foreign)return "mixed";
  if(recognized.some(c=>!c))return foreign?"outside_us":us?"mixed":"unknown";
  return us?"us":"outside_us";
}
function mergeGeography(a:BingGeography,b:BingGeography):BingGeography {
  if(a==="mixed"||b==="mixed"||(a!=="unknown"&&b!=="unknown"&&a!==b))return "mixed";
  return a==="unknown"?b:a;
}
function pageGeography(p:BingPage):BingGeography {
  const declared=p.geography??(p.identities.length?"us":"unknown");
  return p.locations?.length?mergeGeography(declared,"us"):declared;
}

export type BingRelevance = "relevant" | "unrelated" | "unknown";
export const targetedSchemaTypes: Record<string,string> = {
  FuneralHome:"funeral_home", Hospice:"hospice", SeniorLiving:"senior_living",
  AssistedLivingFacility:"senior_living", Cemetery:"memorial_resource",
};
// Generic Organization/LocalBusiness schema alone provides no relevance.
export function categoryFromOrganizationName(value:string):string | undefined {
  const name=value.replace(/\s+/g," ").trim();
  if (/\b(?:funeral (?:home|homes|service|services|chapel|director|directors|care)|mortuary|mortuaries|cremation|crematorium|funeral alternatives|funeral & cremation)\b/i.test(name)) return "funeral_home";
  if (/\bhospice\b/i.test(name))return "hospice";
  if (/\b(?:grief (?:support|center|centre|counseling|care|resources)|bereavement (?:support|center|centre|care|resources)|center for (?:grief|loss|bereavement)|coping with loss)\b/i.test(name))return "grief_support";
  if (/\b(?:senior living|assisted living|retirement (?:community|communities|home|homes)|memory care)\b/i.test(name))return "senior_living";
  if (/\b(?:genealog(?:y|ical)|family history (?:society|center|centre|library)|historical society)\b/i.test(name))return "genealogy";
  if (/\b(?:cemetery|cemeteries|online memorials?|memorial (?:website|websites|pages|service|services)|tribute (?:website|websites|pages))\b/i.test(name))return "memorial_resource";
}
const unrelatedTypes = new Set(["AutoDealer","AutoRepair","Restaurant","FoodEstablishment","NewsMediaOrganization","EmploymentAgency","RealEstateAgent","TravelAgency","VideoProductionCompany","RetailStore","Store","SportsOrganization","MusicGroup","PodcastSeries"]);
export function classifyOrganization(types:string[],name:string):{relevance:BingRelevance;category?:string} {
  const specific=types.map(t=>targetedSchemaTypes[t]).find(Boolean);
  const unrelated=types.some(t=>unrelatedTypes.has(t));
  if(unrelated&&!specific)return {relevance:"unrelated"};
  if(unrelated&&specific)return {relevance:"unknown"};
  const organization=types.some(t=>["Organization","LocalBusiness","Corporation","NGO","ProfessionalService","MedicalOrganization","EducationalOrganization","Library"].includes(t));
  const conflictingName=/\b(?:news(?:paper)?|automotive|video production|podcast|retail|car dealer|employment agency)\b/i.test(name);
  const inferred=organization&&!conflictingName?categoryFromOrganizationName(name):undefined;
  const category=specific||inferred;
  return category?{relevance:"relevant",category}:{relevance:"unknown"};
}

export type BingRead = (url:string)=>Promise<BingPage|null>;
const domain = (raw:string)=>{try{return new URL(raw).hostname.toLowerCase().replace(/^www\./,"");}catch{return "";}};
const blocked = /no[\s.-]+solicit|(?:not|never|must not|may not|shall not|without (?:our )?(?:prior |written )?permission).{0,100}(?:commercial purposes|commercial use|data mining|web crawl|spider|solicit|marketing|advertising)|no[\s.-]+(?:spam|scraping|harvesting|automated access|commercial use)|(?:personal|non-commercial|noncommercial) use only|(?:commercial use|data mining|web crawling|data extraction|contact collection|email harvesting).{0,80}(?:prohibited|forbidden|not permitted|not allowed|requires? (?:prior |written )?permission)|unsolicited\s+(?:commercial|marketing|advertising|email)|prohibit.{0,120}(?:solicit|marketing|harvest|automat|scrap)|(?:not|never|must not|may not|without (?:our )?(?:prior |written )?permission).{0,120}(?:automat|robot|scrap|extract|harvest|collect|store)|(?:automat|robot|scrap|extract|harvest|collect|store).{0,120}(?:prohibited|forbidden|not permitted|without (?:our )?(?:prior |written )?permission)|access denied|security challenge|captcha|cf-chl-/i;
const role = /^(info|office|admin|administration|marketing|communications|communityrelations|partnerships|outreach|publicrelations|media|contact|contactus|hello|general|business)$/;
const sensitive = /\b(patient|clinical|crisis|emergency|hotline|suicide|medical records|intake|obituary|obituaries|condolence)\b/i;
const category = new Set(["funeral_home","hospice","grief_support","senior_living","genealogy","memorial_resource"]);
const states = /^(AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)$/;
const stateNames="Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|District of Columbia|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming".split("|");
const stateCodes="AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
export function normalizeUSRegion(value:string):string {
  const s=value.trim();
  if(states.test(s.toUpperCase()))return s.toUpperCase();
  return stateCodes[stateNames.findIndex(v=>v.toLowerCase()===s.toLowerCase())]||"";
}
const labels=(s:string)=>typeof s==="string"&&s.trim().length>=2&&s.length<=180&&!/[\x00-\x1f\x7f<>@\[\]]/.test(s);
// A complete domestic address must contain a street number/name, street
// designation, city, US state, and five-digit ZIP (optional ZIP+4).
// Do not treat a bare city/state or a number on an obituary page as proof.
const streetPattern=String.raw`\d{1,6}\s+(?:[A-Za-z0-9.'’#/-]+\s+){1,10}(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Boulevard|Blvd|Lane|Ln|Court|Ct|Way|Place|Pl|Parkway|Pkwy|Highway|Hwy|Trail|Trl|Terrace|Ter|Circle|Cir)\.?(?:\s+(?:N|S|E|W|NE|NW|SE|SW))?`;
const cityPattern=/^[A-Za-z][A-Za-z.'’ -]{1,48}$/;
export function structuredUSLocation(street:unknown,city:unknown,state:unknown,zip:unknown):BingLocation|null{
  if(typeof street!=="string"||typeof city!=="string"||typeof state!=="string"||typeof zip!=="string")return null;
  const s=normalizeUSRegion(state);
  if(!s||!cityPattern.test(city.trim())||!/^\d{5}(?:-\d{4})?$/.test(zip.trim())||zip.startsWith("000")||!new RegExp("^"+streetPattern+"(?:$|[ ,])","i").test(street.trim()))return null;
  return {city:city.trim(),state:s};
}
const addressPattern=new RegExp("(?<![A-Za-z0-9])("+streetPattern+")\\s*(?:,\\s*|\\n\\s*|\\s+)(?:\\s*(?:Suite|Ste\\.?|Unit|#)\\s*[A-Za-z0-9-]+\\s*[,\\n]?\\s*)?([A-Za-z][A-Za-z.'’ -]{1,48}?)\\s*[,\\n]?\\s+("+[...stateNames,...stateCodes].join("|")+")\\s+(\\d{5}(?:-\\d{4})?)(?![\\dA-Za-z])","gi");
export function visibleUSLocations(blocks:string[]):BingLocation[]{
  const found=new Map<string,BingLocation>();
  for(const block of blocks){
    if(block.length>420||/\b(?:obituary|visitation|interment|memorial service at|flower delivery|shipping address|billing address|privacy policy|third.party)\b/i.test(block))continue;
    for(const m of block.matchAll(addressPattern)){
      const loc=structuredUSLocation(m[1],m[2],m[3],m[4]);
      if(loc)found.set(loc.city.toLowerCase()+"|"+loc.state,loc);
    }
  }
  return [...found.values()];
}
export function visibleBusinessNames(values:string[]):BingBusinessName[]{
  const found=new Map<string,BingBusinessName>();
  for(const value of values){
    for(const part of value.split(/\s+[|\-–—:]\s+|\s*\|\s*/)){
      const name=part.replace(/^(?:welcome to|home of)\s+/i,"").replace(/\s+/g," ").trim();
      if(!labels(name)||name.length>100||/\b(?:news|newspaper|automotive|video production|podcast|retail|car dealer|employment agency|obituaries|obituary|guide|directory|find|best|top \d+|reviews|how to|contact us|about us)\b/i.test(name))continue;
      if(/^(?:funeral homes?|funeral services?|cremation|hospice|senior living|grief support|cemetery|genealogy|memorial websites?)$/i.test(name))continue;
      const kind=categoryFromOrganizationName(name);
      if(kind)found.set(name.toLowerCase(),{name,category:kind});
    }
  }
  return [...found.values()];
}
function sameSite(raw:string,root:string) {
  try {const u=new URL(raw,root);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&domain(u.href)===domain(root)?u.href:"";}catch{return "";}
}
const policyPath=(u:string)=>/\/(?:terms(?:[-_](?:of[-_])?(?:use|service|conditions)|[-_]and[-_]conditions)?|acceptable[-_]use(?:[-_]policy)?|legal(?:[-_]notice)?|website[-_]terms|privacy(?:[-_](?:policy|notice|statement))?)(?:\/|\.|$)/i.test(new URL(u).pathname);
export function bingPolicyPath(u:string):boolean {try{return policyPath(u);}catch{return false;}}
export const bingPolicyLabel=(label:string)=>/\b(?:terms(?:\s+(?:of\s+(?:use|service)|and\s+conditions))?|acceptable use|legal notice|privacy(?:\s+(?:policy|notice|statement))?)\b/i.test(label);
const contactPath=(u:string)=>/\/(?:contact(?:-us|-locations)?|locations?|about(?:-us)?)(?:\/|\.|$)/i.test(new URL(u).pathname);
type LocatedIdentity={identity:BingIdentity;identityPage:BingPage;relevancePage:BingPage};
function identityForPages(home:BingPage,page:BingPage,root:string):LocatedIdentity|null{
  const pages=home===page?[home]:[home,page];
  const valid=(x:BingIdentity)=>labels(x.name)&&labels(x.city)&&category.has(x.category)&&states.test(x.state)&&domain(x.website)===domain(root);
  const direct=pages.flatMap(p=>p.identities.filter(valid).map(identity=>({identity,identityPage:p,relevancePage:p})));
  const key=(x:BingIdentity)=>x.name.toLowerCase()+"|"+x.category+"|"+x.city.toLowerCase()+"|"+x.state;
  const distinct=new Map(direct.map(x=>[key(x.identity),x]));
  if(distinct.size>1)return null;
  if(distinct.size===1){
    const only=[...distinct.values()][0];
    if(pages.some(p=>(p.locations??[]).some(l=>l.state!==only.identity.state||l.city.toLowerCase()!==only.identity.city.toLowerCase())))return null;
    return only;
  }
  // Only combine independently verified official name and address evidence.
  // Multiple names or cities are left for manual confirmation.
  const names=new Map<string,{name:BingBusinessName;page:BingPage}>();
  const locations=new Map<string,{location:BingLocation;page:BingPage}>();
  for(const p of pages){
    for(const name of p.businessNames??[]){
      if(labels(name.name)&&category.has(name.category))names.set(name.name.toLowerCase()+"|"+name.category,{name,page:p});
    }
    for(const location of p.locations??[]){
      if(labels(location.city)&&states.test(location.state))locations.set(location.city.toLowerCase()+"|"+location.state,{location,page:p});
    }
  }
  if(names.size!==1||locations.size!==1)return null;
  const n=[...names.values()][0],l=[...locations.values()][0];
  const identity={...n.name,...l.location,website:root};
  return valid(identity)?{identity,identityPage:l.page,relevancePage:n.page}:null;
}
type Result = {outcome:string; relevance?:BingRelevance; identityConfirmed?:boolean; facebookUrl?:string; geography?:BingGeography; prospect?:Record<string,unknown>; evidence?:Record<string,unknown>};
export async function checkBingSource(root:string,read:BingRead,links:{ever:number;forever:number}):Promise<Result>{
  if (!domain(root)||!(links.ever>0||links.forever>0)) return {outcome:"invalid_source"};
  const home=await read(root);
  if(!home||domain(home.url)!==domain(root))return {outcome:"unavailable"};
  let geography=pageGeography(home);
  const relevance=home.relevance??(home.identities.some(x=>category.has(x.category))?"relevant":"unknown");
  let identityConfirmed=geography==="us"&&identityForPages(home,home,root)!==null;
  if(geography==="outside_us")return {outcome:"invalid_source",geography,relevance,identityConfirmed};
  if(relevance==="unrelated")return {outcome:"invalid_source",geography,relevance,identityConfirmed};
  if(blocked.test(home.text))return {outcome:"policy_hold",geography,relevance,identityConfirmed};
  // Do not fetch policy/contact pages or create manual work for an unqualified business.
  if(relevance!=="relevant")return {outcome:"identity_unconfirmed",geography,relevance,facebookUrl:home.facebookUrl};
  // Review every discoverable policy on the home and contact pages. If a
  // linked policy cannot be safely read, hold rather than assume it is clear.
  const reviewed=new Set<string>();
  async function reviewPolicies(source:BingPage):Promise<boolean>{
    const candidates=[...new Set([...source.links.filter(x=>{try{return policyPath(new URL(x,source.url).href);}catch{return false;}}),...(source.policyLinks??[])])];
    for(const raw of candidates){
      const url=sameSite(raw,source.url);
      if(!url||!policyPath(url))return false;
      const key=new URL(url).pathname.replace(/\/$/,"")||"/";
      if(reviewed.has(key))continue;
      if(reviewed.size>=3)return false;
      const policy=await read(url);
      if(!policy||(policy.url!==url&&bingCanonicalRedirect(url,policy.url,root)!==policy.url)||blocked.test(policy.text))return false;
      reviewed.add(key);
    }
    return true;
  }
  if(!await reviewPolicies(home))return {outcome:"policy_hold",geography,relevance,identityConfirmed};
  const contacts=[...new Set(home.links.map(x=>sameSite(x,root)).filter(x=>x&&contactPath(x)))].sort((a,b)=>Number(/contact/i.test(b))-Number(/contact/i.test(a)));
  const page=contacts.length?await read(contacts[0]):home;
  if(!page||domain(page.url)!==domain(root))return {outcome:"contact_unavailable",facebookUrl:home.facebookUrl,geography,relevance,identityConfirmed};
  if(blocked.test(page.text)||!await reviewPolicies(page))return {outcome:"policy_hold",geography,relevance,identityConfirmed};
  geography=mergeGeography(geography,pageGeography(page));
  if(page.relevance==="unrelated")return {outcome:"identity_unconfirmed",geography,relevance,identityConfirmed:false};
  if(geography==="outside_us")return {outcome:"invalid_source",geography,relevance,identityConfirmed};
  if(geography!=="us")return {outcome:"identity_unconfirmed",facebookUrl:page.facebookUrl||home.facebookUrl,geography,relevance,identityConfirmed};
  const located=identityForPages(home,page,root);
  identityConfirmed=geography==="us"&&located!==null;
  if(!located)return {outcome:"identity_unconfirmed",facebookUrl:page.facebookUrl||home.facebookUrl,geography,relevance,identityConfirmed};
  const {identity,identityPage,relevancePage}=located;
  const findEmails=(source:BingPage)=>{
    const emails=new Set<string>();
    for(const m of source.text.matchAll(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}/gi)){
      const email=m[0].toLowerCase(),[local,host]=email.split("@"),idx=m.index??0;
      const context=source.text.slice(Math.max(0,idx-100),idx+email.length+100);
      const prefix=source.text.slice(Math.max(0,idx-70),idx);
      const appropriate=!/(patient|clinical|medical|crisis|nursing|billing|therapy|therapist|counsel|physician|doctor|chaplain|emergency|unsubscribe|privacy|postmaster|(^|[._+-])abuse([._+-]|$)|no[._+-]?reply|do[._+-]?not[._+-]?reply)/.test(local);
      const generalLabel=/(?:general (?:inquiries|enquiries|contact)|business (?:inquiries|enquiries|email)|office email|email us|main office)\s*[:\-–]?\s*$/i.test(prefix);
      if(appropriate&&!sensitive.test(context)&&((host===domain(root)&&role.test(local))||generalLabel))emails.add(email);
    }
    return emails;
  };
  // Only after policy/access checks and US identity have been established.
  // Prefer the contact page, then the already retrieved official homepage.
  let source=page,emails=findEmails(page);
  if(!emails.size&&page!==home){source=home;emails=findEmails(home);}
  if(emails.size!==1)return {outcome:emails.size?"ambiguous_contact":"no_published_contact",facebookUrl:page.facebookUrl||home.facebookUrl,geography,relevance,identityConfirmed};
  const email=[...emails][0],website=new URL("/",home.url).href;
  const basis="Bing competitor backlinks: EverLoved "+links.ever+", ForeverMissed "+links.forever+". Official public pages and discoverable site policies checked; no collection or outreach restriction detected. No affirmative consent claimed.";
  const fit="US organization identified through the Bing competitor backlink report and its official website.";
  return {outcome:"verified",geography,relevance,identityConfirmed,prospect:{name:identity.name,category:identity.category,city:identity.city,state:identity.state,website,source:identityPage.url,evidence:relevancePage.url,fit,basis,checked:true},evidence:{verified:true,terms_checked:true,website,email,contact_url:source.url,identity_url:identityPage.url,relevance_url:relevancePage.url,basis,fit}};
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
