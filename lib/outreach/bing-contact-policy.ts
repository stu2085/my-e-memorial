// Review visible source policies and access restrictions before extracting business contacts.
// A lack of explicit permission wording is not itself a restriction; do not claim consent.
export type BingLocation = {city:string;state:string};
export type BingZipAddress = {street:string;city:string;zip:string};
export type BingZipVerifier=(address:BingZipAddress)=>Promise<BingLocation|null>;
export type BingBusinessName = {name:string;category:string};
export type BingIdentity = {name:string;category:string;city:string;state:string;website:string};
export type BingGeography = "us" | "outside_us" | "unknown" | "mixed";
export type BingPage = {relevance?:BingRelevance;url:string; text:string; links:string[]; policyLinks?:string[]; identities:BingIdentity[]; businessNames?:BingBusinessName[]; locations?:BingLocation[]; zipAddresses?:BingZipAddress[]; readerDiagnostic?:{addressBlocks:number;visibleTextLocationMatches:number;declaredCountryCount:number;structuredNameCount:number;headingCount:number}; facebookUrl?:string; geography?:BingGeography};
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
// A business address needs a street and city plus a US state, verified ZIP,
// or geographic telephone area code in the same contact block.
const streetPattern=String.raw`\d{1,6}\s+(?:[A-Za-z0-9.'’#/-]+\s+){1,10}(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Boulevard|Blvd|Lane|Ln|Court|Ct|Way|Place|Pl|Parkway|Pkwy|Highway|Hwy|Trail|Trl|Terrace|Ter|Circle|Cir)\.?(?:\s+(?:N|S|E|W|NE|NW|SE|SW))?`;
// Geographic NPAs in NANPA's 2025 Annual Report, Attachment A.
// Unknown, foreign, non-geographic and toll-free numbers never infer a state.
// Telephone evidence is used only in an official street/city contact block;
// a phone number alone is not location proof.
const npaByState:Record<string,string>={
  AL:"205 251 256 334 659 938",
  AK:"907",
  AZ:"480 520 602 623 928",
  AR:"327 479 501 870",
  CA:"209 213 279 310 323 341 350 369 408 415 424 442 510 530 559 562 619 626 628 650 657 661 669 707 714 738 747 760 805 818 820 831 840 858 909 916 925 949 951",
  CO:"303 719 720 970 983",
  CT:"203 475 860 959",
  DE:"302",
  DC:"202 771",
  FL:"239 305 321 324 352 386 407 448 561 645 656 689 727 728 754 772 786 813 850 863 904 941 954",
  GA:"229 404 470 478 678 706 762 770 912 943",
  HI:"808",
  ID:"208 986",
  IL:"217 224 309 312 331 447 464 618 630 708 730 773 779 815 847 861 872",
  IN:"219 260 317 463 574 765 812 930",
  IA:"319 515 563 641 712",
  KS:"316 620 785 913",
  KY:"270 364 502 606 859",
  LA:"225 318 337 504 985",
  ME:"207",
  MD:"227 240 301 410 443 667",
  MA:"339 351 413 508 617 774 781 857 978",
  MI:"231 248 269 313 517 586 616 734 810 906 947 989",
  MN:"218 320 507 612 651 763 924 952",
  MS:"228 601 662 769",
  MO:"235 314 417 557 573 636 660 816 975",
  MT:"406",
  NE:"308 402 531",
  NV:"702 725 775",
  NH:"603",
  NJ:"201 551 609 640 732 848 856 862 908 973",
  NM:"505 575",
  NY:"212 315 329 332 347 363 516 518 585 607 624 631 646 680 716 718 838 845 914 917 929 934",
  NC:"252 336 472 704 743 828 910 919 980 984",
  ND:"701",
  OH:"216 220 234 283 326 330 380 419 436 440 513 567 614 740 937",
  OK:"405 539 572 580 918",
  OR:"458 503 541 971",
  PA:"215 223 267 272 412 445 484 570 582 610 717 724 814 835 878",
  RI:"401",
  SC:"803 821 839 843 854 864",
  SD:"605",
  TN:"423 615 629 731 865 901 931",
  TX:"210 214 254 281 325 346 361 409 430 432 469 512 682 713 726 737 806 817 830 832 903 915 936 940 945 956 972 979",
  UT:"385 435 801",
  VT:"802",
  VA:"276 434 540 571 686 703 757 804 826 948",
  WA:"206 253 360 425 509 564",
  WV:"304 681",
  WI:"262 274 353 414 534 608 715 920",
  WY:"307"
};
const geographicNpa=new Map(Object.entries(npaByState).flatMap(([s,codes])=>codes.split(" ").map(c=>[c,s] as const)));
export function usPhoneState(value:string):string|null{
  const m=value.trim().match(/^(?:\+?1[ .-]*)?\(?([2-9]\d{2})\)?[ .-]*[2-9]\d{2}[ .-]*\d{4}$/);
  return m?geographicNpa.get(m[1])??null:null;
}
const validZip=(s:unknown):s is string=>typeof s==="string"&&/^\d{5}(?:-\d{4})?$/.test(s.trim())&&!s.trim().startsWith("000");
const cityPattern=/^[A-Za-z][A-Za-z.'’ -]{1,48}$/;
const validStreet=(s:unknown):s is string=>typeof s==="string"&&new RegExp("^"+streetPattern+"(?:$|[ ,])","i").test(s.trim());
export function structuredUSLocation(street:unknown,city:unknown,state:unknown,zip:unknown,telephone?:unknown):BingLocation|null{
  if(typeof city!=="string"||!cityPattern.test(city.trim()))return null;
  const region=typeof state==="string"?state.trim():"";
  // State/city on official business address metadata is sufficient even if
  // street/ZIP are missing or malformed. A phone-only fallback needs a street.
  if(region){const s=normalizeUSRegion(region);return s?{city:city.trim(),state:s}:null;}
  if(!validStreet(street)||(zip!=null&&String(zip).trim()&&!validZip(zip)))return null;
  const s=typeof telephone==="string"?usPhoneState(telephone):null;
  return s?{city:city.trim(),state:s}:null;
}
export function zipAddress(street:unknown,city:unknown,state:unknown,zip:unknown):BingZipAddress|null{
  if(!validStreet(street)||typeof city!=="string"||!cityPattern.test(city.trim())||typeof state==="string"&&state.trim()||!validZip(zip))return null;
  return {street:street.trim(),city:city.trim(),zip:zip.trim().slice(0,5)};
}
// The government geocoder can return an address range, not proof that a
// business occupies a particular building. Require matching published city,
// ZIP, street number, and one unambiguous US state.
export function verifiedCensusAddress(raw:unknown,a:BingZipAddress):BingLocation|null{
  if(!raw||typeof raw!=="object")return null;
  const result=(raw as {result?:{addressMatches?:unknown}}).result;
  const matches=result?.addressMatches;
  if(!Array.isArray(matches)||!matches.length||matches.length>10)return null;
  const found=new Map<string,BingLocation>();
  const norm=(v:unknown)=>typeof v==="string"?v.trim().toLowerCase().replace(/\s+/g," "):"";
  for(const item of matches){
    const c=item?.addressComponents;
    const streetNumber=a.street.match(/^\d+/)?.[0];
    if(!c||norm(c.city)!==norm(a.city)||c.zip!==a.zip||typeof c.state!=="string"||!states.test(c.state)||!streetNumber||typeof item.matchedAddress!=="string"||!item.matchedAddress.startsWith(streetNumber+" "))return null;
    const loc={city:a.city,state:c.state};
    found.set(loc.state,loc);
  }
  return found.size===1?[...found.values()][0]:null;
}
const addressStart="(?<![A-Za-z0-9])("+streetPattern+")\\s*(?:,\\s*|\\n\\s*|\\s+)(?:\\s*(?:Suite|Ste\\.?|Unit|#)\\s*[A-Za-z0-9-]+\\s*[,\\n]?\\s*)?([A-Za-z][A-Za-z.'’ -]{1,48}?)";
const regionPattern=new RegExp(addressStart+"\\s*[,\\n]?\\s+("+[...stateNames,...stateCodes].join("|")+")(?=\\s|,|$|\\.)[ \\t]*(?:,?[ \\t]+(\\d{5}(?:-\\d{4})?)(?![\\dA-Za-z]))?","gi");
const zipPattern=new RegExp(addressStart+"\\s*[,\\n]?\\s+(\\d{5}(?:-\\d{4})?)(?![\\dA-Za-z])","gi");
const phonePattern=new RegExp(addressStart+"\\s*[,\\n]?\\s+(?:phone\\s*:?\\s*)?((?:\\+?1[ .-]*)?\\(?[2-9]\\d{2}\\)?[ .-]*[2-9]\\d{2}[ .-]*\\d{4})(?!\\d)","gi");
const usableAddressBlock=(block:string)=>block.length<=420&&!/\b(?:obituary|visitation|interment|memorial service at|flower delivery|shipping address|billing address|privacy policy|third.party)\b/i.test(block);
export function visibleUSLocations(blocks:string[]):BingLocation[]{
  const found=new Map<string,BingLocation>();
  const add=(loc:BingLocation|null)=>{if(loc)found.set(loc.city.toLowerCase()+"|"+loc.state,loc);};
  for(const block of blocks){
    if(!usableAddressBlock(block))continue;
    // Protect against Canadian/foreign addresses that happen to use a US-like
    // abbreviation or telephone code (country metadata is checked separately).
    if(/\b(?:Canada|United Kingdom|Australia|New Zealand|Ireland|Germany|France|Mexico|Philippines|India)\b/i.test(block))continue;
    for(const m of block.matchAll(regionPattern))if(m[3].length>2||m[3]===m[3].toUpperCase())add(structuredUSLocation(m[1],m[2],m[3],m[4]));
    const labelled=new RegExp("^(?:address|office location|business location|location)\\s*:?\\s*([A-Za-z][A-Za-z.'’ -]{1,48}?)\\s*,\\s*("+[...stateNames,...stateCodes].join("|")+")\\s*$","i");
    const m=block.trim().match(labelled);if(m)add(structuredUSLocation(undefined,m[1],m[2],undefined));
    for(const m of block.matchAll(phonePattern)){
      // The city must not be a city followed by a state abbreviation or
      // another country. If a state was printed, use the state evidence.
      if(/[,\n]/.test(m[2])||m[2].trim().split(/\s+/).length>4)continue;
      const trailing=m[2].trim().split(/\s+/).at(-1)||"";
      if(normalizeUSRegion(trailing)||/\b(?:Canada|Ontario|Quebec|Alberta|British Columbia|England|Scotland|Wales)\b/i.test(m[2]))continue;
      add(structuredUSLocation(m[1],m[2],undefined,undefined,m[3]));
    }
  }
  return [...found.values()];
}
export function visibleZipAddresses(blocks:string[]):BingZipAddress[]{
  const found=new Map<string,BingZipAddress>();
  for(const block of blocks){
    if(!usableAddressBlock(block)||/\b(?:Canada|United Kingdom|Australia|New Zealand|Ireland|Germany|France|Mexico|Philippines|India)\b/i.test(block))continue;
    for(const m of block.matchAll(zipPattern)){
      if(normalizeUSRegion(m[2].trim().split(/\s+/).at(-1)||""))continue;
      const z=zipAddress(m[1],m[2],undefined,m[3]);
      if(z)found.set(z.street.toLowerCase()+"|"+z.city.toLowerCase()+"|"+z.zip,z);
    }
  }
  return [...found.values()];
}
export function visibleBusinessNames(values:string[]):BingBusinessName[]{
  const found=new Map<string,BingBusinessName>();
  for(const value of values){
    for(const part of value.split(/\s+[|\-–—:]\s+|\s*\|\s*/)){
      const name=part.replace(/^(?:welcome to|home of|about(?: us)?|contact(?: us)?|locations? of)\s+/i,"").replace(/\s+/g," ").trim();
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
// Prefer the official contact and locations pages, not an introductory About page.
export function bingContactPriority(u:string):number{
  const path=new URL(u).pathname;
  if(/(?:^|\/)contact(?:-us|-locations)?(?:\/|\.|$)/i.test(path))return 3;
  if(/(?:^|\/)locations?(?:\/|\.|$)/i.test(path))return 2;
  if(/(?:^|\/)about(?:-us)?(?:\/|\.|$)/i.test(path))return 1;
  return 0;
}
type LocatedIdentity={identity:BingIdentity;identityPage:BingPage;relevancePage:BingPage};
function identityForPages(home:BingPage,page:BingPage,root:string):LocatedIdentity|null{
  const pages=home===page?[home]:[home,page];
  const valid=(x:BingIdentity)=>labels(x.name)&&labels(x.city)&&category.has(x.category)&&states.test(x.state)&&domain(x.website)===domain(root);
  const direct=pages.flatMap(p=>p.identities.filter(valid).map(identity=>({identity,identityPage:p,relevancePage:p})));
  const nameKey=(x:BingBusinessName)=>x.name.toLowerCase().replace(/\s+/g," ").trim()+"|"+x.category;
  const distinct=new Set(direct.map(x=>nameKey(x.identity)));
  if(distinct.size>1)return null;
  if(distinct.size===1){
    // Multiple locations for the same named business are valid. Prefer an
    // identity from its contact page, then its published homepage location.
    return direct.find(x=>x.identityPage===page)||direct[0];
  }
  // Combine official name and address evidence. Distinct organizations
  // remain ambiguous, while multiple US locations of one name are allowed.
  const names=new Map<string,{name:BingBusinessName;page:BingPage}>();
  const locations=new Map<string,{location:BingLocation;page:BingPage}>();
  for(const p of pages){
    for(const name of p.businessNames??[]){
      if(labels(name.name)&&category.has(name.category))names.set(nameKey(name),{name,page:p});
    }
    for(const location of p.locations??[]){
      if(labels(location.city)&&states.test(location.state))locations.set(location.city.toLowerCase()+"|"+location.state,{location,page:p});
    }
  }
  if(names.size!==1||!locations.size)return null;
  const n=[...names.values()][0],l=[...locations.values()].find(x=>x.page===page)||[...locations.values()][0];
  const identity={...n.name,...l.location,website:root};
  return valid(identity)?{identity,identityPage:l.page,relevancePage:n.page}:null;
}
type Result = {outcome:string; relevance?:BingRelevance; identityConfirmed?:boolean; identityFailure?:string; facebookUrl?:string; geography?:BingGeography; prospect?:Record<string,unknown>; evidence?:Record<string,unknown>};
export async function checkBingSource(root:string,read:BingRead,links:{ever:number;forever:number},verifyZip?:BingZipVerifier,diagnosticOnly=false):Promise<Result>{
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
  const contacts=[...new Set(home.links.map(x=>sameSite(x,root)).filter(x=>x&&contactPath(x)))].sort((a,b)=>bingContactPriority(b)-bingContactPriority(a));
  const page=contacts.length?await read(contacts[0]):home;
  if(!page||domain(page.url)!==domain(root))return {outcome:"contact_unavailable",facebookUrl:home.facebookUrl,geography,relevance,identityConfirmed};
  if(blocked.test(page.text)||!await reviewPolicies(page))return {outcome:"policy_hold",geography,relevance,identityConfirmed};
  geography=mergeGeography(geography,pageGeography(page));
  // Verify a missing-state ZIP only for relevant, policy-checked public business addresses.
  if(geography==="unknown"&&verifyZip){
    const candidates=[...new Map([...(home.zipAddresses??[]),...(page.zipAddresses??[])].map(z=>[z.street+"|"+z.city+"|"+z.zip,z])).values()];
    if(candidates.length>0&&candidates.length<=3){
      const results=await Promise.all(candidates.map(async z=>{try{return await verifyZip(z);}catch{return null;}}));
      if(results.every((x):x is BingLocation=>x!==null&&states.test(x.state)&&labels(x.city))){
        for(let i=0;i<candidates.length;i++){
          const src=page.zipAddresses?.some(v=>v.street===candidates[i].street&&v.city===candidates[i].city&&v.zip===candidates[i].zip)?page:home;
          src.locations=[...(src.locations??[]),results[i]];
        }
        geography=mergeGeography(pageGeography(home),pageGeography(page));
      }
    }
  }
  if(page.relevance==="unrelated")return {outcome:"identity_unconfirmed",geography,relevance,identityConfirmed:false};
  if(geography==="outside_us")return {outcome:"invalid_source",geography,relevance,identityConfirmed};
  if(geography!=="us")return {outcome:"identity_unconfirmed",identityFailure:geography==="mixed"?"conflicting_geography":"no_confirmed_us_location",facebookUrl:page.facebookUrl||home.facebookUrl,geography,relevance,identityConfirmed};
  const located=identityForPages(home,page,root);
  identityConfirmed=geography==="us"&&located!==null;
  if(!located){
    const pages=home===page?[home]:[home,page];
    const names=new Set(pages.flatMap(p=>[...(p.businessNames??[]),...p.identities].filter(n=>labels(n.name)&&category.has(n.category)).map(n=>n.name.toLowerCase().replace(/\s+/g," ").trim()+"|"+n.category)));
    const locationCount=pages.reduce((n,p)=>n+p.identities.length+(p.locations??[]).length,0);
    return {outcome:"identity_unconfirmed",identityFailure:names.size>1?"conflicting_business_names":!names.size?"business_name_not_found":!locationCount?"business_city_state_not_found":"identity_evidence_incomplete",facebookUrl:page.facebookUrl||home.facebookUrl,geography,relevance,identityConfirmed};
  }
  const {identity,identityPage,relevancePage}=located;
  if(diagnosticOnly)return {outcome:"identity_confirmed",geography,relevance,identityConfirmed};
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
