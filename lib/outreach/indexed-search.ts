// Cached Exa Lite search only. Results are leads, NEVER verified intake evidence.
export const INDEX_TABLE = "outreach_indexed_lead_attempts";
// One reconsideration of the legacy review backlog: midnight Jan 1 Eastern.
export const LEGACY_REVIEW_CUTOFF = "2027-01-01T05:00:00.000Z";
const ROLE = /^(info|office|admin|administration|marketing|communications|communityrelations|partnerships|outreach|publicrelations|media|contact|contactus|hello|general|business)$/;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const RESTRICTED = /permission|robot|blocked|restriction|security challenge|no[ .-]?solicit|terms|do not bypass|do not retry|captcha|cloudflare|mask(ed|s|ing)|obfuscat|protected form|no further access|access denied|automated access|do not contact|individual obituary|family obituary|personal mailbox/i;
const SENSITIVE = /\b(patient|clinical|crisis|emergency|hotline|suicide|medical records|intake|obituary|obituaries|condolence)\b/i;
const NO_ACCESS = /no\s+solicit|unsolicited\s+(?:commercial|marketing|advertising|email)|prohibit.{0,50}(?:solicit|marketing|harvest|automat)|access denied|captcha|security challenge|cloudflare/i;
type Outcome = "no_public_role_lead" | "ambiguous_lead" | "provider_unavailable" | "provider_quota" | "provider_denied" | "malformed_response";
export type Finding = {outcome: Outcome} | {outcome:"lead_needs_verification"; source_url:string; mailbox:string};
export type Target = {domain:string;status:"pending"|"needs_review"|"deferred";checked_at:string|null;everloved_backlinks:number;forevermissed_backlinks:number;research_note:string|null};
export type Attempt = {domain:string;outcome:string;hour_slot:string};
export const safeDomain = (s:unknown):s is string => typeof s==="string" && s.length<=253 && DOMAIN.test(s) && !/\.(invalid|test|example|localhost)$/.test(s);
export function eligibleTarget(row:Target):boolean {
  return safeDomain(row.domain) && ["pending","needs_review","deferred"].includes(row.status)
    && (row.status!=="needs_review" || (typeof row.checked_at==="string" && Date.parse(row.checked_at)<Date.parse(LEGACY_REVIEW_CUTOFF)))
    && Number.isSafeInteger(row.everloved_backlinks) && Number.isSafeInteger(row.forevermissed_backlinks)
    && (row.everloved_backlinks>0 || row.forevermissed_backlinks>0) && !RESTRICTED.test(row.research_note||"");
}
export function domainFromWebsite(raw:unknown):string {
  try { return typeof raw==="string"?new URL(raw).hostname.toLowerCase().replace(/^www\./,""):""; } catch { return ""; }
}
function safeContactUrl(raw:unknown,domain:string) {
  try {
    if(typeof raw!=="string" || raw.length>1500 || !/^https:\/\/[a-zA-Z0-9.-]+\/[^\s@]*$/.test(raw)) return null;
    const u=new URL(raw);
    if (u.protocol!=="https:" || u.username || u.password || u.port || u.search || u.hash || domainFromWebsite(raw)!==domain) return null;
    if (u.pathname!=="/" && !/(?:^|\/)(?:contact(?:-us)?|about(?:-us)?|our-location(?:s)?|locations?)(?:\/|\.|$)/i.test(u.pathname)) return null;
    if (SENSITIVE.test(u.pathname)) return null;
    return u.href;
  } catch { return null; }
}
export function extractIndexedLead(domain:string,raw:unknown):Finding {
  if (!safeDomain(domain) || !raw || typeof raw!=="object" || !("results" in raw) || !Array.isArray(raw.results) || raw.results.length>5) return {outcome:"malformed_response"};
  const leads=new Map<string,string>();
  for(const row of raw.results) {
    if(!row || typeof row!=="object") continue;
    const url=safeContactUrl(row.url,domain);
    if(!url || typeof row.text!=="string" || row.text.length>10000 || NO_ACCESS.test(row.text) || SENSITIVE.test(String(row.title||""))) continue;
    for(const match of row.text.matchAll(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}/gi)) {
      const mailbox=match[0].toLowerCase();
      const [local,host]=mailbox.split("@");
      const idx=match.index??0;
      if(host!==domain || !ROLE.test(local) || SENSITIVE.test(row.text.slice(Math.max(0,idx-100),idx+mailbox.length+100))) continue;
      if (!leads.has(mailbox)) leads.set(mailbox,url);
    }
  }
  if(leads.size!==1) return {outcome:leads.size>1?"ambiguous_lead":"no_public_role_lead"};
  const [mailbox,source_url]=[...leads][0];
  return {outcome:"lead_needs_verification",mailbox,source_url};
}
export async function searchIndexedContact(domain:string,key:string,fetcher:typeof fetch=fetch):Promise<Finding> {
  if(!safeDomain(domain) || !key.trim()) return {outcome:"provider_denied"};
  try {
    const res=await fetcher("https://api.exa.ai/search",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(4000),headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
      body:JSON.stringify({query:"Official organization contact page for "+domain+" general business email address",type:"lite",numResults:5,includeDomains:[domain,"www."+domain],contents:{text:{maxCharacters:8000}}})
    });
    if(res.status===402||res.status===429)return {outcome:"provider_quota"};
    if(res.status===401||res.status===403)return {outcome:"provider_denied"};
    if(!res.ok)return {outcome:"provider_unavailable"};
    if(!res.body)return {outcome:"malformed_response"};
    const reader=res.body.getReader();let body="",size=0;const decoder=new TextDecoder();
    try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>128000){await reader.cancel();return {outcome:"malformed_response"};}body+=decoder.decode(value,{stream:true});}}
    finally{reader.releaseLock();}
    try{return extractIndexedLead(domain,JSON.parse(body+decoder.decode()));}catch{return {outcome:"malformed_response"};}
  }catch{return {outcome:"provider_unavailable"};}
}
type Claim={id:string;domain:string;expected_status:Target["status"];expected_checked_at:string|null;hour_slot:string;slot:number};
type Inputs={targets:Target[];attempts:Attempt[];existingDomains:string[];now?:number;claim:(row:Claim)=>Promise<boolean>;complete:(id:string,finding:Finding)=>Promise<boolean>;search:(domain:string)=>Promise<Finding>};
export async function runIndexedPilot(input:Inputs){
  const now=input.now??Date.now(),hour=new Date(Math.floor(now/3600000)*3600000).toISOString(),month=new Date(now).toISOString().slice(0,7);
  const empty={attempted:0,leads:0,unconfirmed:0,approvals:0,emailsSent:0};
  // A quota/authorization stop is sticky for the UTC month, no automated retries.
  if(input.attempts.some(a=>a.hour_slot.slice(0,7)===month && ["provider_quota","provider_denied"].includes(a.outcome)))return {...empty,status:"provider_stop"};
  const seen=new Set([...input.existingDomains,...input.attempts.map(a=>a.domain)]);
  const targets=input.targets.filter(t=>eligibleTarget(t)&&!seen.has(t.domain)&&(t.status!=="deferred"||(t.checked_at!==null&&Date.parse(t.checked_at)<now-7*86400000))).sort((a,b)=>
    Number(b.everloved_backlinks>0&&b.forevermissed_backlinks>0)-Number(a.everloved_backlinks>0&&a.forevermissed_backlinks>0)
    || Number(/funeral|cremat|hospice|grief|memorial|genealog|senior/i.test(b.domain))-Number(/funeral|cremat|hospice|grief|memorial|genealog|senior/i.test(a.domain))
    || b.everloved_backlinks+b.forevermissed_backlinks-a.everloved_backlinks-a.forevermissed_backlinks||a.domain.localeCompare(b.domain));
  const outcomes: {domain:string;outcome:string;searched:boolean}[]=[];
  await Promise.all(targets.slice(0,2).map(async(t,i)=>{
    const id=crypto.randomUUID();let searched=false;
    try{
      if(!await input.claim({id,domain:t.domain,expected_status:t.status,expected_checked_at:t.checked_at,hour_slot:hour,slot:i+1})){outcomes.push({domain:t.domain,outcome:"claim_unconfirmed",searched});return;}
      searched=true;const result=await input.search(t.domain);
      if(!await input.complete(id,result)){outcomes.push({domain:t.domain,outcome:"save_unconfirmed",searched});return;}
      outcomes.push({domain:t.domain,outcome:result.outcome,searched});
    }catch{outcomes.push({domain:t.domain,outcome:"save_unconfirmed",searched});}
  }));
  return {status:outcomes.some(o=>o.outcome.endsWith("_unconfirmed"))?"incomplete":"ok",attempted:outcomes.filter(o=>o.searched).length,leads:outcomes.filter(o=>o.outcome==="lead_needs_verification").length,unconfirmed:outcomes.filter(o=>o.outcome.endsWith("_unconfirmed")).length,approvals:0,emailsSent:0,outcomes};
}
