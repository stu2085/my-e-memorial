// A source-policy review must precede extracting contact information.
// General robots allowance alone does not authorize collecting or retaining contacts.
export type BingIdentity = {name:string;category:string;city:string;state:string;website:string};
export type BingGeography = "us" | "outside_us" | "unknown" | "mixed";
export type BingPage = {relevance?:BingRelevance;url:string; text:string; links:string[]; identities:BingIdentity[]; facebookUrl?:string; geography?:BingGeography};
// Classify only explicitly declared countries on official organization metadata;
// never infer location from a top-level domain, IP address, or missing country.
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
  if(!recognized.length || recognized.some(c=>!c))return "unknown";
  const us=recognized.includes("US"),foreign=recognized.some(c=>c!=="US");
  return us&&foreign?"mixed":us?"us":"outside_us";
}
function mergeGeography(a:BingGeography,b:BingGeography):BingGeography {
  if(a==="mixed"||b==="mixed"||(a!=="unknown"&&b!=="unknown"&&a!==b))return "mixed";
  return a==="unknown"?b:a;
}
function pageGeography(p:BingPage):BingGeography {
  return p.geography ?? (p.identities.length?"us":"unknown");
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
const blocked = /no[\s.-]+solicit|unsolicited\s+(?:commercial|marketing|advertising|email)|prohibit.{0,120}(?:solicit|marketing|harvest|automat|scrap)|(?:not|never|must not|may not|without (?:our )?(?:prior |written )?permission).{0,120}(?:automat|robot|scrap|extract|harvest|collect|store)|(?:automat|robot|scrap|extract|harvest|collect|store).{0,120}(?:prohibited|forbidden|not permitted|without (?:our )?(?:prior |written )?permission)|access denied|security challenge|captcha|cf-chl-/i;
const affirmative = /(?:automated (?:access|collection|retrieval)|(?:robots|crawlers) (?:may|can) (?:access|collect|retrieve)).{0,160}(?:public(?:ly available)? (?:content|information|data)|public pages).{0,160}(?:permitted|allowed|authorized)|(?:permit|allow|authorize).{0,100}(?:automated (?:access|collection|retrieval)).{0,160}(?:public(?:ly available)? (?:content|information|data)|public pages)/i;
const reuse = /(?:permit|allow|authorize).{0,120}(?:reuse|use|retain|store).{0,120}(?:public(?:ly available)? (?:information|data|content)|business contact)|(?:public(?:ly available)? (?:information|data|content)|business contact).{0,120}(?:may be|can be).{0,60}(?:reused|stored|retained|used)/i;
const role = /^(info|office|admin|administration|marketing|communications|communityrelations|partnerships|outreach|publicrelations|media|contact|contactus|hello|general|business)$/;
const sensitive = /\b(patient|clinical|crisis|emergency|hotline|suicide|medical records|intake|obituary|obituaries|condolence)\b/i;
const category = new Set(["funeral_home","hospice","grief_support","senior_living","genealogy","memorial_resource"]);
const states = /^(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)$/;
const stateNames="Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|District of Columbia|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming".split("|");
const stateCodes="AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
export function normalizeUSRegion(value:string):string {
  const s=value.trim();
  if(states.test(s.toUpperCase()))return s.toUpperCase();
  return stateCodes[stateNames.findIndex(v=>v.toLowerCase()===s.toLowerCase())]||"";
}
const labels=(s:string)=>typeof s==="string"&&s.trim().length>=2&&s.length<=180&&!/[\x00-\x1f\x7f<>@\[\]]/.test(s);
function sameSite(raw:string,root:string) {
  try {const u=new URL(raw,root);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&domain(u.href)===domain(root)?u.href:"";}catch{return "";}
}
const policyPath=(u:string)=>/\/(?:terms(?:-of-(?:use|service))?|terms-and-conditions|acceptable-use(?:-policy)?|legal|website-terms)(?:\/|\.|$)/i.test(new URL(u).pathname);
const contactPath=(u:string)=>/\/(?:contact(?:-us|-locations)?|locations?|about(?:-us)?)(?:\/|\.|$)/i.test(new URL(u).pathname);
type Result = {outcome:string; relevance?:BingRelevance; identityConfirmed?:boolean; facebookUrl?:string; geography?:BingGeography; prospect?:Record<string,unknown>; evidence?:Record<string,unknown>};
export async function checkBingSource(root:string,read:BingRead,links:{ever:number;forever:number}):Promise<Result>{
  if (!domain(root)||!(links.ever>0||links.forever>0)) return {outcome:"invalid_source"};
  const home=await read(root);
  if(!home||domain(home.url)!==domain(root))return {outcome:"unavailable"};
  let geography=pageGeography(home);
  const relevance=home.relevance??(home.identities.some(x=>category.has(x.category))?"relevant":"unknown");
  let identityConfirmed=geography==="us"&&home.identities.some(x=>labels(x.name)&&labels(x.city)&&category.has(x.category)&&states.test(x.state)&&domain(x.website)===domain(root));
  if(geography==="outside_us")return {outcome:"invalid_source",geography,relevance,identityConfirmed};
  if(relevance==="unrelated")return {outcome:"invalid_source",geography,relevance,identityConfirmed};
  if(blocked.test(home.text))return {outcome:"policy_hold",geography,relevance,identityConfirmed};
  // Do not fetch policy/contact pages or create manual work for an unqualified business.
  if(relevance!=="relevant")return {outcome:"identity_unconfirmed",geography,relevance,facebookUrl:home.facebookUrl};
  const policies=[...new Set(home.links.map(x=>sameSite(x,root)).filter(x=>x&&policyPath(x)))];
  if(!policies.length||policies.length>2)return {outcome:"permission_unconfirmed",facebookUrl:home.facebookUrl,geography,relevance,identityConfirmed};
  // Separate policy pages are reviewed before a contact page is requested.
  let explicit=false;
  for(const url of policies){
    const policy=await read(url);
    if(!policy||(policy.url!==url&&bingCanonicalRedirect(url,policy.url,root)!==policy.url)||blocked.test(policy.text))return {outcome:"policy_hold",geography,relevance,identityConfirmed};
    if(affirmative.test(policy.text)&&reuse.test(policy.text))explicit=true;
  }
  if(!explicit)return {outcome:"permission_unconfirmed",facebookUrl:home.facebookUrl,geography,relevance,identityConfirmed};
  const contacts=[...new Set(home.links.map(x=>sameSite(x,root)).filter(x=>x&&contactPath(x)))].sort((a,b)=>Number(/contact/i.test(b))-Number(/contact/i.test(a)));
  const page=contacts.length?await read(contacts[0]):home;
  if(!page||domain(page.url)!==domain(root))return {outcome:"contact_unavailable",facebookUrl:home.facebookUrl,geography,relevance,identityConfirmed};
  if(blocked.test(page.text))return {outcome:"policy_hold",geography,relevance,identityConfirmed};
  geography=mergeGeography(geography,pageGeography(page));
  if(page.relevance==="unrelated")return {outcome:"identity_unconfirmed",geography,relevance,identityConfirmed:false};
  if(geography==="outside_us")return {outcome:"invalid_source",geography,relevance,identityConfirmed};
  if(geography!=="us")return {outcome:"identity_unconfirmed",facebookUrl:page.facebookUrl||home.facebookUrl,geography,relevance,identityConfirmed};
  const identities=[...home.identities,...page.identities].filter(x=>labels(x.name)&&labels(x.city)&&category.has(x.category)&&states.test(x.state)&&domain(x.website)===domain(root));
  const unique=new Map(identities.map(x=>[x.name.toLowerCase()+"|"+x.city.toLowerCase()+"|"+x.state,x]));
  identityConfirmed=geography==="us"&&unique.size===1;
  if(unique.size!==1)return {outcome:"identity_unconfirmed",facebookUrl:page.facebookUrl||home.facebookUrl,geography,relevance,identityConfirmed};
  const identity=[...unique.values()][0];
  const identityPage=home.identities.includes(identity)?home:page;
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
  // Only after explicit permission and US identity have been established.
  // Prefer the contact page, then the already retrieved official homepage.
  let source=page,emails=findEmails(page);
  if(!emails.size&&page!==home){source=home;emails=findEmails(home);}
  if(emails.size!==1)return {outcome:emails.size?"ambiguous_contact":"no_published_contact",facebookUrl:page.facebookUrl||home.facebookUrl,geography,relevance,identityConfirmed};
  const email=[...emails][0],website=new URL("/",home.url).href;
  const basis="Bing competitor backlinks: EverLoved "+links.ever+", ForeverMissed "+links.forever+". Official policy explicitly permits automated access and reuse of public information.";
  const fit="US organization identified through the Bing competitor backlink report and its official website.";
  return {outcome:"verified",geography,relevance,identityConfirmed,prospect:{name:identity.name,category:identity.category,city:identity.city,state:identity.state,website,source:identityPage.url,evidence:identityPage.url,fit,basis,checked:true},evidence:{verified:true,terms_checked:true,website,email,contact_url:source.url,identity_url:identityPage.url,relevance_url:identityPage.url,basis,fit}};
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
