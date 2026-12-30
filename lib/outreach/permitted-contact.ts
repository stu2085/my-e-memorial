import { parse, type DefaultTreeAdapterMap } from "parse5";
import robots from "robots-parser";
import { resolve4 } from "node:dns/promises";
import { request } from "node:https";
import { checkServerIdentity } from "node:tls";
import { publicAddress } from "./backlinks";

export const CONTACT_SOURCE = "permitted_contact_pages_v1";
const AGENT = "MyEMemorialContactResearch";
const ROLE = /^(info|office|admin|administration|marketing|communications|communityrelations|partnerships|outreach|publicrelations|media|contact|hello|general|business)$/;
const RESTRICTED_CONTEXT = /\b(patient|clinical|crisis|emergency|hotline|suicide|medical records|intake)\b/i;

export type Permission = {
  id: string; candidate_id: string; website_url: string; page_url: string;
  permission_basis: string; evidence_url: string | null; review_notes: string;
  reviewed_at: string; expires_at: string; revoked_at: string | null; updated_at: string;
};
export type Candidate = {
  id: string; website_url: string | null; country: string; status: string;
  updated_at: string; qualification_result: Record<string, unknown> | null;
};
export type ContactResult =
  | { outcome: "lead" | "no_business_address"; emails: string[]; contactPages: string[] }
  | { outcome: "permission_required" | "blocked" | "unavailable" };

const host = (u: URL) => u.hostname.replace(/^www\./, "");
function safeUrl(raw: string | null | undefined) {
  try {
    if (!raw || raw.length > 1500 || /[\x00-\x20\\]/.test(raw)) return null;
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.port || u.username || u.password || u.search || u.hash ||
        !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(u.hostname)) return null;
    return u;
  } catch { return null; }
}
export function permittedPage(p: Permission, c: Candidate, now = Date.now()) {
  if (c.id !== p.candidate_id || c.country !== "US" || !["pending", "needs_review"].includes(c.status) ||
      p.revoked_at !== null || !["terms_explicitly_allow", "written_permission", "owned_website"].includes(p.permission_basis) ||
      !p.review_notes?.trim() ||
      !Number.isFinite(Date.parse(p.reviewed_at)) || Date.parse(p.reviewed_at) > now ||
      !(Date.parse(p.expires_at) > now)) return null;
  if (p.permission_basis === "terms_explicitly_allow" && !safeUrl(p.evidence_url)) return null;
  const website = safeUrl(c.website_url), authorized = safeUrl(p.website_url), page = safeUrl(p.page_url);
  if (!website || !authorized || !page || host(website) !== host(authorized) || host(page) !== host(authorized)) return null;
  return page;
}
function roleAddress(raw: string, domain: string) {
  const value = raw.trim().toLowerCase();
  const parts = value.split("@");
  return parts.length === 2 && ROLE.test(parts[0]) && parts[1] === domain ? value : null;
}
type Node = DefaultTreeAdapterMap["node"];
function textContent(n: Node, max = 250): string {
  if (n.nodeName === "#text" && "value" in n) return n.value.slice(0,max);
  if ("tagName" in n && excluded(n)) return "";
  if ("childNodes" in n) return n.childNodes.map(x => textContent(x,max)).join(" ").slice(0,max);
  return "";
}
function excluded(n: DefaultTreeAdapterMap["element"]) {
  return ["head","script","style","noscript","template","iframe","form","input","textarea","select","svg","object","embed"].includes(n.tagName) ||
    n.attrs.some(a => a.name === "hidden" || (a.name === "aria-hidden" && a.value === "true") ||
      (a.name === "style" && /display\s*:\s*none|visibility\s*:\s*hidden/i.test(a.value)));
}
export function extractContactLeads(html: string, page: URL): ContactResult {
  const emails = new Set<string>(), links = new Set<string>();
  const stack: { node: Node; sensitive: boolean }[] = [{node: parse(html), sensitive: false}];
  const domain = host(page);
  // Treat every finding as a lead, never as verified identity or consent.
  while (stack.length) {
    const {node:n, sensitive:ancestorSensitive} = stack.pop()!;
    let sensitive = ancestorSensitive;
    if ("tagName" in n) {
      if (excluded(n)) continue;
      if (["p","li","td","address","section","article","a"].includes(n.tagName))
        sensitive ||= RESTRICTED_CONTEXT.test(textContent(n));
      if (n.tagName === "a" && !sensitive) {
        const href = n.attrs.find(a => a.name === "href")?.value;
        const label = textContent(n).trim();
        if (href && label && /^mailto:/i.test(href)) {
          const email=roleAddress(href.slice(7),domain);
          if (email) emails.add(email);
        } else if (href && /\b(contact(?: us)?|about(?: us)?)\b/i.test(label)) {
          try {
            // Do not honor an alternate <base> and never automatically fetch links.
            const link=safeUrl(new URL(href,page).href);
            if (link && host(link)===domain && link.href!==page.href) links.add(link.href);
          } catch { /* malformed reference */ }
        }
      }
    }
    if (n.nodeName === "#text" && "value" in n && !sensitive && !RESTRICTED_CONTEXT.test(n.value)) {
      // Match entire mailbox-like tokens so a personal or longer subdomain
      // address cannot be truncated into a role address.
      for (const match of n.value.matchAll(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}/gi)) {
        const email=roleAddress(match[0],domain);
        if (email) emails.add(email);
      }
    }
    if ("childNodes" in n)
      for (let i=n.childNodes.length-1;i>=0;i--) stack.push({node:n.childNodes[i],sensitive});
  }
  return {outcome:emails.size?"lead":"no_business_address",emails:[...emails].sort().slice(0,8),contactPages:[...links].sort().slice(0,8)};
}

type Read = (url: URL, signal: AbortSignal, policy: boolean, ip: string) => Promise<string>;
type Resolve = (hostname: string) => Promise<string[]>;
const read: Read = (url,signal,policy,ip) => new Promise((resolve,reject) => {
  const fail = () => reject(Error("page_unavailable"));
  const req=request({
    hostname:ip, servername:url.hostname, checkServerIdentity:(_,cert)=>checkServerIdentity(url.hostname,cert),
    path:url.pathname, agent:false, signal,
    headers:{Host:url.hostname,"User-Agent":AGENT+" (+https://www.myememorial.com)","Accept-Encoding":"identity"},
  },res=>{
    if (policy && res.statusCode===404) {res.destroy();resolve("");return;}
    if (res.statusCode!==200 || !(policy?/^text\/plain\b/i:/^text\/html\b/i).test(res.headers["content-type"]||"") ||
        (res.headers["content-encoding"] && res.headers["content-encoding"]!=="identity")) {
      res.destroy();fail();return;
    }
    let size=0;const chunks:Buffer[]=[];
    res.on("data",(chunk:Buffer)=>{size+=chunk.length;if(size>(policy?256000:1000000)){res.destroy();fail();}else chunks.push(chunk);});
    res.on("error",fail);
    res.on("end",()=>res.complete?resolve(Buffer.concat(chunks).toString("utf8")):fail());
  });
  req.on("error",fail);req.end();
});

export async function discoverPermittedContact(p: Permission,c: Candidate,dependencies: {resolve?:Resolve;read?:Read;now?:()=>number}={}): Promise<ContactResult> {
  const now=dependencies.now??Date.now;
  const page=permittedPage(p,c,now());
  if (!page) return {outcome:"permission_required"};
  const signal=AbortSignal.timeout(9000);
  const load=dependencies.read??read;
  let abort: (() => void)|undefined;
  try {
    const addresses=await Promise.race([
      (dependencies.resolve??resolve4)(page.hostname),
      new Promise<never>((_,reject)=>{abort=()=>reject(Error("timeout"));signal.addEventListener("abort",abort,{once:true});}),
    ]);
    if (!addresses.length || !addresses.every(publicAddress)) return {outcome:"unavailable"};
    const policy=new URL("/robots.txt",page);
    const rules=robots(policy.href,await load(policy,signal,true,addresses[0]));
    if (rules.isAllowed(page.href,AGENT)!==true || (rules.getCrawlDelay(AGENT)??0)>0)
      return {outcome:"blocked"};
    if (!permittedPage(p,c,now())) return {outcome:"permission_required"};
    const html=await load(page,signal,false,addresses[0]);
    if (!html.trim() || /cf-chl-|<title[^>]*>\s*(?:just a moment|access denied|captcha)/i.test(html))
      return {outcome:"unavailable"};
    if (!permittedPage(p,c,now())) return {outcome:"permission_required"};
    return extractContactLeads(html,page);
  } catch {return {outcome:"unavailable"};}
  finally {if(abort)signal.removeEventListener("abort",abort);}
}
