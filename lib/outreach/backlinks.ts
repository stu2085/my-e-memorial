import { parse, type DefaultTreeAdapterMap } from "parse5";
import { normalizeUSRegion, classifyBingCountries, bingCanonicalRedirect, classifyOrganization, categoryFromOrganizationName, bingPolicyPath, bingPolicyLabel, structuredUSLocation, visibleUSLocations, visibleBusinessNames, visibleZipAddresses, zipAddress, verifiedCensusAddress, type BingZipAddress, type BingLocation, type BingBusinessName, type BingRelevance, type BingIdentity, type BingPage } from "./bing-contact-policy";
import { officialFacebookLink } from "./facebook-link";
import ip from "ipaddr.js";
import robots from "robots-parser";
import { resolve4 } from "node:dns/promises";
import { request } from "node:https";
const agent = "MyEMemorialLinkCheck";
export function publicAddress(s: string) {
  return (
    ip.IPv4.isValidFourPartDecimal(s) &&
    ip.parse(s).range() === "unicast" &&
    !/^192\.0\.0\./.test(s)
  );
}
export function allowedPage(page: string, website: string) {
  const u = new URL(page);
  const host = (x: URL) => x.hostname.replace(/^www\./, "");
  return (
    u.protocol === "https:" &&
    !u.port &&
    !u.username &&
    !u.password &&
    host(u) === host(new URL(website)) &&
    /^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname)
  );
}
class BingRedirect extends Error { constructor(readonly location:string){super("canonical_redirect");} }
class BingHttpError extends Error { constructor(readonly reason:string){super(reason);} }
function read(u: URL, address: string, policy: boolean, signal: AbortSignal, userAgent = agent, redirectAware=false) {
  return new Promise<string>((ok, fail) => {
    const reject = () => fail(Error("Unavailable"));
    const req = request(
      {
        hostname: address,
        servername: u.hostname,
        headers: {
          Host: u.hostname,
          "User-Agent": userAgent + " (+https://www.myememorial.com)",
          "Accept-Encoding": "identity",
        },
        path: u.pathname + u.search,
        agent: false,
        signal,
      },
      (res) => {
        const type = res.headers["content-type"] || "";
        if(redirectAware && [301,302,307,308].includes(res.statusCode??0) && typeof res.headers.location==="string"){
          res.destroy();fail(new BingRedirect(res.headers.location));return;
        }
        if (policy && res.statusCode === 404) {
          res.destroy();
          ok("");
          return;
        }
        if (
          res.statusCode !== 200 ||
          !(policy ? /^text\/plain\b/i : /^text\/html\b/i).test(type) ||
          (res.headers["content-encoding"] &&
            res.headers["content-encoding"] !== "identity")
        ) {
          res.destroy();
          if(redirectAware)fail(new BingHttpError(res.statusCode!==200?"http_"+String(res.statusCode??0):"unsupported_content_type"));else reject();
          return;
        }
        let size = 0;
        const chunks: Buffer[] = [];
        res.on("data", (buf: Buffer) => {
          size += buf.length;
          if (size > (policy ? 512000 : 1500000)) {
            res.destroy();
            reject();
          } else chunks.push(buf);
        });
        res.on("error", reject);
        res.on("end", () =>
          res.complete ? ok(Buffer.concat(chunks).toString()) : reject(),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
}
export function hasLink(html: string, page: string, destination: string) {
  const root = parse(html);
  const links: string[] = [];
  let base = page,
    seen = false;
  const stack: DefaultTreeAdapterMap["node"][] = [root];
  while (stack.length) {
    const n = stack.pop()!;
    if ("tagName" in n) {
      if (
        ["script", "style", "noscript", "template", "iframe"].includes(
          n.tagName,
        ) ||
        n.attrs.some((a) => a.name === "hidden")
      )
        continue;
      const href = n.attrs.find((a) => a.name === "href")?.value;
      if (href && n.tagName === "base" && !seen) {
        base = new URL(href, page).href;
        seen = true;
      }
      if (href && n.tagName === "a") links.push(href);
    }
    if ("childNodes" in n)
      for (let i = n.childNodes.length - 1; i >= 0; i--)
        stack.push(n.childNodes[i]);
  }
  const target = new URL(destination);
  const path = (u: URL) => u.pathname.replace(/\/$/, "");
  return links.some((href) => {
    try {
      const u = new URL(href, base);
      return (
        /^https?:$/.test(u.protocol) &&
        !u.username &&
        !u.password &&
        !u.port &&
        ["www.myememorial.com", "myememorial.com"].includes(u.hostname) &&
        path(u) === path(target) &&
        Array.from(target.searchParams).every(
          ([k, v]) => u.searchParams.get(k) === v,
        )
      );
    } catch {
      return false;
    }
  });
}
export async function checkPage(
  page: string,
  website: string,
  destination: string,
) {
  try {
    if (!allowedPage(page, website)) return "unavailable";
    const url = new URL(page),
      policy = new URL("/robots.txt", url);
    const signal = AbortSignal.timeout(9500);
    const addresses = await Promise.race([
      resolve4(url.hostname),
      new Promise<never>((_, fail) =>
        signal.addEventListener("abort", () => fail(Error()), { once: true }),
      ),
    ]);
    if (!addresses.length || !addresses.every(publicAddress))
      return "unavailable";
    const rules = robots(
      policy.href,
      await read(policy, addresses[0], true, signal),
    );
    if (
      rules.isAllowed(url.href, agent) !== true ||
      (rules.getCrawlDelay(agent) ?? 0) > 0
    )
      return "blocked";
    const html = await read(url, addresses[0], false, signal);
    if (
      !html.trim() ||
      /cf-chl-|<title[^>]*>\s*(?:just a moment|access denied|captcha)/i.test(
        html,
      )
    )
      return "unavailable";
    return hasLink(html, page, destination) ? "present" : "missing";
  } catch {
    return "unavailable";
  }
}
export function resultFor(
  row: {
    first_verified_at: string | null;
    status: string;
    missing_once: boolean;
  },
  outcome: string,
) {
  if (outcome === "present")
    return { status: "active", missing_once: false, check_note: "Link found" };
  if (outcome !== "missing")
    return {
      status: "inaccessible",
      missing_once: false,
      check_note:
        outcome === "blocked"
          ? "Site policy prevented check"
          : "Page unavailable or redirected",
    };
  if (!row.first_verified_at)
    return {
      status: "unverified",
      missing_once: false,
      check_note: "No matching link found",
    };
  if (row.status === "removed" || row.missing_once)
    return {
      status: "removed",
      missing_once: false,
      check_note: "Link absent on repeat check",
    };
  return {
    status: "unverified",
    missing_once: true,
    check_note: "Link missing · awaiting second check",
  };
}

// Only called after independent source permission review. A robots allowance is
// necessary, not sufficient; this does not establish site terms or identity.
export async function readOfficialContact(page: string, website: string) {
  const userAgent = "MyEMemorialContactCheck";
  try {
    if (!allowedPage(page, website)) return {status:"blocked" as const};
    const url = new URL(page);
    if (url.search || url.hash || (url.pathname !== "/" && !/(?:^|\/)(?:contact(?:-us)?|about(?:-us)?|our-location(?:s)?|locations?)(?:\/|\.|$)/i.test(url.pathname))) return {status:"blocked" as const};
    const policy = new URL("/robots.txt", url);
    const signal = AbortSignal.timeout(9500);
    const addresses = await Promise.race([
      resolve4(url.hostname),
      new Promise<never>((_, fail) => signal.addEventListener("abort", () => fail(Error()), {once:true})),
    ]);
    if(!addresses.length || !addresses.every(publicAddress)) return {status:"unavailable" as const};
    const rules = robots(policy.href, await read(policy, addresses[0], true, signal, userAgent));
    if(rules.isAllowed(url.href,userAgent)!==true || (rules.getCrawlDelay(userAgent)??0)>0) return {status:"blocked" as const};
    const html=await read(url,addresses[0],false,signal,userAgent);
    if(!html.trim() || /cf-chl-|<title[^>]*>\s*(?:just a moment|access denied|captcha)/i.test(html)) return {status:"unavailable" as const};
    const root=parse(html);
    const text:string[]=[];
    const links:string[]=[];
    const stack:DefaultTreeAdapterMap["node"][]=[root];
    while(stack.length){
      const node=stack.pop()!;
      if("tagName" in node && (
        ["head","script","style","noscript","template","iframe","svg","textarea","input"].includes(node.tagName) ||
        node.attrs.some(a=>a.name==="hidden" || a.name==="aria-hidden"&&a.value==="true" || a.name==="style"&&/(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(a.value))
      ))continue;
      if("tagName" in node && node.tagName==="a") { const href=node.attrs.find(a=>a.name==="href")?.value; if(href) links.push(href); }
      if(node.nodeName==="#text" && "value" in node) {
        text.push(node.value as string);
      }
      if("childNodes" in node)for(let i=node.childNodes.length-1;i>=0;i--)stack.push(node.childNodes[i]);
    }
    return {status:"ok" as const,url:page,text:text.join(" "),facebookUrl:officialFacebookLink(links)};
  }catch{return {status:"unavailable" as const};}
}


// Read only the small set of official homepage, policy and contact URLs used by
// the Bing worker. Every request independently checks robots and public DNS.
export async function readBingPublicPage(page:string,website:string,onFailure:(reason:string)=>void=()=>{},diagnostic=false):Promise<BingPage|null>{
  const userAgent="MyEMemorialContactCheck";
  const fail=(reason:string)=>{onFailure(reason);return null;};
  try{
    if(!allowedPage(page,website))return fail("invalid_url");
    let url=new URL(page);
    if(url.search||url.hash||(url.pathname!=="/"&&!/(?:^|\/)(?:contact(?:-us|-locations)?|about(?:-us)?|locations?)(?:\/|\.|$)/i.test(url.pathname)&&!bingPolicyPath(url.href)))return fail("invalid_page_path");
    const signal=AbortSignal.timeout(12000);
    let html="";
    for(let step=0;step<3;step++){
      const policy=new URL("/robots.txt",url);
      let addresses:string[];
      try{addresses=await Promise.race([resolve4(url.hostname),new Promise<never>((_,reject)=>signal.addEventListener("abort",()=>reject(Error()),{once:true}))]);}catch{return fail(signal.aborted?"dns_timeout":"dns_unavailable");}
      if(!addresses.length||!addresses.every(publicAddress))return fail("non_public_dns");
      let robotsText:string;
      try{robotsText=await read(policy,addresses[0],true,signal,userAgent,true);}
      catch(e){
        if(e instanceof BingRedirect){
          const next=bingCanonicalRedirect(policy.href,e.location,website);
          if(!next)return fail("robots_redirect_not_canonical");
          const nextPage=new URL(url.pathname,next);
          if(nextPage.href===url.href)return fail("robots_redirect_loop");
          url=nextPage;continue;
        }
        return fail("robots_"+(e instanceof BingHttpError?e.reason:signal.aborted?"timeout":"connection_failed"));
      }
      const rules=robots(policy.href,robotsText);
      if(rules.isAllowed(url.href,userAgent)!==true)return fail("robots_disallowed");
      if((rules.getCrawlDelay(userAgent)??0)>0)return fail("robots_crawl_delay");
      try{html=await read(url,addresses[0],false,signal,userAgent,true);}
      catch(e){
        if(e instanceof BingRedirect){
          const next=bingCanonicalRedirect(url.href,e.location,website);
          if(!next)return fail("page_redirect_not_canonical");
          url=new URL(next);continue;
        }
        return fail("page_"+(e instanceof BingHttpError?e.reason:signal.aborted?"timeout":"connection_failed"));
      }
      break;
    }
    if(!html.trim())return fail("empty_or_redirect_limit");
    if(/cf-chl-|<title[^>]*>\s*(?:just a moment|access denied|captcha)/i.test(html))return fail("access_challenge");
    page=url.href;
    const root=parse(html),text:string[]=[],links:string[]=[],policyLinks:string[]=[],identities:BingIdentity[]=[],countries:string[]=[],relevances:BingRelevance[]=[],businessNames:BingBusinessName[]=[],addressBlocks:string[]=[],organizationLocations:BingLocation[]=[],zipOnly:BingZipAddress[]=[],headings:string[]=[];
    let pageTitle="";
    const inspect=(v:unknown,depth=0)=>{
      if(depth>4||!v||typeof v!=="object")return;
      if(Array.isArray(v)){for(const item of v.slice(0,30))inspect(item,depth+1);return;}
      const x=v as Record<string,unknown>;
      if(x["@graph"])inspect(x["@graph"],depth+1);
      const raw=Array.isArray(x["@type"])?x["@type"]:[x["@type"]];
      const schemaTypes=raw.map(k=>typeof k==="string"?k.replace(/^https?:\/\/schema\.org\//,""):"");
      if(typeof x.name!=="string"||typeof x.url!=="string"||!allowedPage(new URL(x.url,page).href,website))return;
      const assessment=classifyOrganization(schemaTypes,x.name);
      relevances.push(assessment.relevance);
      const kind=assessment.category;
      if(kind)businessNames.push({name:x.name,category:kind});
      const a=x.address as Record<string,unknown>|undefined;
      if(!a||typeof a!=="object")return;
      const country=typeof a.addressCountry==="string"?a.addressCountry:(a.addressCountry as {name?:string}|undefined)?.name;
      if((kind||assessment.relevance==="unrelated"||schemaTypes.some(k=>["Organization","LocalBusiness","Corporation","NGO","ProfessionalService","MedicalOrganization","EducationalOrganization","Library"].includes(k)))&&typeof country==="string")countries.push(country);
      if(!kind||typeof a.addressLocality!=="string")return;
      const countryStatus=typeof country==="string"?classifyBingCountries([country]):null;
      if(countryStatus==="us"){
        identities.push({name:x.name,category:kind,city:a.addressLocality,state:typeof a.addressRegion==="string"?normalizeUSRegion(a.addressRegion):"",website:new URL(x.url,page).href});
      }else if(!country){
        const location=structuredUSLocation(a.streetAddress,a.addressLocality,a.addressRegion,a.postalCode,x.telephone);
        if(location){organizationLocations.push(location);identities.push({name:x.name,category:kind,...location,website:new URL(x.url,page).href});}
        else {const z=zipAddress(a.streetAddress,a.addressLocality,a.addressRegion,a.postalCode);if(z)zipOnly.push(z);}
      }
    };
    // Extract only short, visibly rendered address blocks associated with
    // official contact/location markup, not arbitrary page or obituary text.
    type DomNode=DefaultTreeAdapterMap["node"];
    const visibleBlock=(n:DomNode,depth=0):string=>{
      if(depth>12)return "";
      if(n.nodeName==="#text"&&"value" in n)return String(n.value);
      if("tagName" in n){
        if(["script","style","noscript","template","iframe","svg","textarea","input"].includes(n.tagName)||n.attrs.some(a=>a.name==="hidden"||a.name==="aria-hidden"&&a.value==="true"||a.name==="style"&&/(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(a.value)))return "";
        if(n.tagName==="br")return "\n";
      }
      return "childNodes" in n?n.childNodes.map(c=>visibleBlock(c,depth+1)).join(" "):"";
    };
    const contactPage=/\/(?:contact(?:-us|-locations)?|locations?|about(?:-us)?)(?:\/|\.|$)/i.test(url.pathname);
    const addressContext=(n:DomNode):boolean=>{
      let parent:DomNode|null=n;
      for(let i=0;parent&&i<12;i++){
        if("tagName" in parent&&(parent.tagName==="footer"||parent.tagName==="address"||parent.attrs.some(a=>["class","id","itemprop","role"].includes(a.name)&&/(?:^|[\s_-])(?:address|location|contact|footer)(?:$|[\s_-])/i.test(a.value))))return true;
        parent="parentNode" in parent?parent.parentNode:null;
      }
      return contactPage;
    };
    const stack:DefaultTreeAdapterMap["node"][]=[root];
    while(stack.length){
      const node=stack.pop()!;
      if("tagName" in node){
        if(node.tagName==="script"&&node.attrs.some(a=>a.name==="type"&&a.value==="application/ld+json")){
          const raw=node.childNodes.filter(n=>n.nodeName==="#text"&&"value" in n).map(n=>(n as {value:string}).value).join("");
          if(raw.length<100000)try{inspect(JSON.parse(raw));}catch{/* Invalid metadata is not evidence. */}
          continue;
        }
        if(node.tagName==="title")pageTitle=node.childNodes.filter(n=>n.nodeName==="#text"&&"value" in n).map(n=>(n as {value:string}).value).join(" ");
        if(["script","style","noscript","template","iframe","svg","textarea","input","title","meta","link"].includes(node.tagName)||node.attrs.some(a=>a.name==="hidden"||a.name==="aria-hidden"&&a.value==="true"||a.name==="style"&&/(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(a.value)))continue;
        if(node.tagName==="h1")headings.push(visibleBlock(node));
        if(!bingPolicyPath(page)&&["address","p","div","li","span"].includes(node.tagName)&&addressContext(node)){
          const block=visibleBlock(node).trim();
          if(block.length>=12&&block.length<=420)addressBlocks.push(block);
        }
        if(node.tagName==="a"){
          const href=node.attrs.find(a=>a.name==="href")?.value;
          if(href){
            links.push(href);
            const label=(n:DefaultTreeAdapterMap["node"]):string=>n.nodeName==="#text"&&"value" in n?String(n.value):"childNodes" in n?n.childNodes.map(label).join(" "):"";
            if(bingPolicyLabel(label(node)))policyLinks.push(href);
          }
        }
      }
      if(node.nodeName==="#text"&&"value" in node)text.push(node.value as string);
      if("childNodes" in node)for(let i=node.childNodes.length-1;i>=0;i--)stack.push(node.childNodes[i]);
    }
    const absolute=links.flatMap(h=>{try{return [new URL(h,page).href];}catch{return [];}});
    const positive=relevances.includes("relevant"), negative=relevances.includes("unrelated");
    const names=businessNames.length?businessNames:visibleBusinessNames([pageTitle,...headings]);
    const relevance:BingRelevance=positive&&negative?"unknown":negative?"unrelated":positive||names.length>0?"relevant":"unknown";
    const locations=bingPolicyPath(page)?[]:[...organizationLocations,...visibleUSLocations(addressBlocks)];
    const declared=classifyBingCountries(countries);
    const zipAddresses=bingPolicyPath(page)?[]:[...zipOnly,...visibleZipAddresses(addressBlocks)];
    const geography=countries.length&&declared==="unknown"&&(locations.length||zipAddresses.length)?"mixed":declared;
    // Count address-shaped strings outside the selected contact blocks only for
    // diagnosis. These counts never contribute to qualification.
    const readerDiagnostic=diagnostic?(()=>{const all=text.join(" ");const windows:string[]=[];for(let i=0;i<Math.min(all.length,30000);i+=180)windows.push(all.slice(i,i+350));return {addressBlocks:addressBlocks.length,visibleTextLocationMatches:visibleUSLocations(windows).length,declaredCountryCount:countries.length,structuredNameCount:businessNames.length,headingCount:headings.length};})():undefined;
    return {url:page,text:text.join(" "),links:absolute,policyLinks:policyLinks.flatMap(h=>{try{return [new URL(h,page).href];}catch{return [];}}),identities,businessNames:names,locations,zipAddresses,readerDiagnostic,geography,relevance,facebookUrl:officialFacebookLink(absolute)};
  }catch{return fail("page_processing_error");}
}

// Public business street/city/ZIP only. No email, telephone, customer record,
// solicitation, API key, or paid contact provider is involved.
export async function verifyBingUSZip(a:BingZipAddress):Promise<BingLocation|null>{
  try{
    const url=new URL("https://geocoding.geo.census.gov/geocoder/locations/address");
    url.search=new URLSearchParams({street:a.street,city:a.city,zip:a.zip,benchmark:"Public_AR_Current",format:"json"}).toString();
    const response=await fetch(url,{signal:AbortSignal.timeout(3500),redirect:"error",cache:"no-store",headers:{"Accept":"application/json"}});
    if(!response.ok)return null;
    const data:unknown=await response.json();
    return verifiedCensusAddress(data,a);
  }catch{return null;}
}
