import { parse, type DefaultTreeAdapterMap } from "parse5";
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
function read(u: URL, address: string, policy: boolean, signal: AbortSignal, userAgent = agent) {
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
          reject();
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
