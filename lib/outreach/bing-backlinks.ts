// Import the exact Bing Webmaster Tools Similar Sites referring-domain export.
// Source records are not approved prospects. Never overwrite a reviewed domain.
export const MAX_BING_CSV = 512_000;
const domainPattern = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
export function reportDomain(value: unknown): string {
  if (typeof value !== "string" || value.length > 300) return "";
  try {
    const u = new URL(value.includes("://") ? value : "https://" + value);
    const d = u.hostname.toLowerCase().replace(/^www\./, "");
    return ["http:", "https:"].includes(u.protocol) && !u.username && !u.password &&
      !u.port && domainPattern.test(d) && d.length <= 253 ? d : "";
  } catch { return ""; }
}
function count(s: string): number {
  if (!/^\d{1,10}$/.test(s)) throw Error("Invalid backlink count.");
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n > 2147483647) throw Error("Invalid backlink count.");
  return n;
}
function records(raw: string): string[][] {
  const output: string[][] = [];
  let row: string[] = [], value = "", quoted = false, afterQuote = false;
  const push = () => { row.push(value); value = ""; afterQuote = false; };
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (quoted) {
      if (c === '"' && raw[i+1] === '"') { value += '"'; i++; }
      else if (c === '"') { quoted = false; afterQuote = true; }
      else value += c;
    } else if (c === ",") push();
    else if (c === "\r" || c === "\n") {
      if (c === "\r" && raw[i+1] === "\n") i++;
      push(); if (row.some(Boolean)) output.push(row); row = [];
    } else if (afterQuote) throw Error("Invalid CSV format.");
    else if (c === '"' && value === "") quoted = true;
    else if (c === '"') throw Error("Invalid CSV format.");
    else value += c;
  }
  if (quoted) throw Error("Invalid CSV format.");
  push(); if (row.some(Boolean)) output.push(row);
  return output;
}
export type BingSource = {domain:string; website_url:string; everloved_backlinks:number; forevermissed_backlinks:number};
export function parseBingBacklinks(raw: unknown) {
  if (typeof raw !== "string" || raw.length > MAX_BING_CSV || !raw.trim()) throw Error("Choose a Bing CSV export under 512 KB.");
  const [header, ...data] = records(raw.replace(/^\uFEFF/, ""));
  if (!header || header.length !== 4 || header[0].trim().toLowerCase() !== "domain" || data.length > 1000) throw Error("Use the Bing Similar Sites referring-domain export, up to 1,000 rows.");
  const cols = header.slice(1).map(h => {
    const m = h.trim().match(/^(https?:\/\/[^\s]+)\s+BacklinksCount$/i);
    return m ? reportDomain(m[1]) : "";
  });
  if (new Set(cols).size !== 3 || !["myememorial.com","everloved.com","forevermissed.com"].every(d => cols.includes(d))) throw Error("Choose MyEMemorial, EverLoved and ForeverMissed in Bing Similar Sites.");
  const index = (d: string) => 1 + cols.indexOf(d);
  const blocked = new Set<string>(cols);
  const byDomain = new Map<string, BingSource>();
  let excluded = 0, duplicates = 0;
  for (const row of data) {
    if (row.length !== 4) throw Error("Invalid CSV row.");
    const d = reportDomain(row[0]);
    const ours = count(row[index("myememorial.com")]), ever = count(row[index("everloved.com")]), forever = count(row[index("forevermissed.com")]);
    if (!d || blocked.has(d) || ours > 0 || (!ever && !forever)) { excluded++; if (d && ours > 0) { blocked.add(d); byDomain.delete(d); } continue; }
    if (byDomain.has(d)) { duplicates++; const p = byDomain.get(d)!; p.everloved_backlinks = Math.max(p.everloved_backlinks, ever); p.forevermissed_backlinks = Math.max(p.forevermissed_backlinks, forever); }
    else byDomain.set(d,{domain:d, website_url:"https://"+d, everloved_backlinks:ever, forevermissed_backlinks:forever});
  }
  return {total:data.length, excluded, duplicates, sources:[...byDomain.values()]};
}
export function newBingSources(sources: BingSource[], existing: string[]) {
  const seen = new Set(existing.map(reportDomain).filter(Boolean));
  return sources.filter(s => !seen.has(s.domain));
}
