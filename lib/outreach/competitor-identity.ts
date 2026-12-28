// Licensed structured identity hints only. Never fetch candidate sites or discover
// email addresses. A Wikidata match is not approval, contact evidence, or proof
// of relevance. Qualification remains in the existing reviewed evidence queue.
export const IDENTITY_SOURCE = "competitor_wikidata_identity_v1";
export const IDENTITY_ENDPOINT = "https://query-next.wikidata.org/sparql";
export const BATCH_LIMIT = 8;
const MAX_RESPONSE = 256 * 1024;

export type IdentityHint =
  | { kind: "match"; evidenceUrl: string }
  | { kind: "no_match" }
  | { kind: "ambiguous" };

export class IdentitySourceError extends Error {
  constructor(public readonly reason: "rate_limited" | "unavailable" | "invalid_response",
    public readonly retryAt: string | null = null) {
    super(reason);
  }
}

export function normalizedDomain(value: string): string | null {
  const domain = value.toLowerCase().replace(/^www\./, "");
  if (domain.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) return null;
  return domain;
}

export function identityQuery(domains: string[]): string {
  if (!domains.length || domains.length > BATCH_LIMIT) throw Error("Invalid batch size");
  const sites = new Set<string>();
  for (const raw of domains) {
    const domain = normalizedDomain(raw);
    if (!domain) throw Error("Invalid domain");
    for (const protocol of ["http", "https"])
      for (const host of [domain, "www." + domain])
        for (const suffix of ["", "/"]) sites.add(`<${protocol}://${host}${suffix}>`);
  }
  // Indexed exact P856 values; avoid fuzzy scans and recursive class traversal.
  // P17=United States is an identity hint, not a determination of eligibility.
  return `PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
SELECT DISTINCT ?item ?website WHERE {
 VALUES ?website { ${[...sites].join(" ")} }
 ?item wdt:P856 ?website ; wdt:P17 wd:Q30 .
} LIMIT 201`;
}

async function readBounded(response: Response): Promise<unknown> {
  if (!response.body) throw new IdentitySourceError("invalid_response");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_RESPONSE) throw new IdentitySourceError("invalid_response");
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally { await reader.cancel().catch(() => {}); }
}

function retryDate(value: string | null, now: number): string {
  const seconds = value && /^\d+$/.test(value) ? Number(value) * 1000 : NaN;
  const when = Number.isFinite(seconds) ? now + seconds : Date.parse(value || "");
  // The normal schedule is hourly. Honor longer server retry instructions.
  return new Date(Math.min(8640000000000000, Math.max(now + 3600000, Number.isFinite(when) ? when : 0))).toISOString();
}

export function parseIdentityHints(domains: string[], data: unknown): Map<string, IdentityHint> {
  const rows = (data as {results?: {bindings?: unknown[]}})?.results?.bindings;
  if (!Array.isArray(rows) || rows.length >= 201) throw new IdentitySourceError("invalid_response");
  const matches = new Map<string, Set<string>>();
  for (const domain of domains) matches.set(domain, new Set());
  for (const row of rows) {
    const r = row as {item?:{value?:string};website?:{value?:string}};
    const m = r?.item?.value?.match(/^https?:\/\/www\.wikidata\.org\/entity\/(Q[1-9]\d*)$/);
    if (!m || typeof r?.website?.value !== "string") throw new IdentitySourceError("invalid_response");
    let site: URL;
    try { site = new URL(r.website.value); } catch { throw new IdentitySourceError("invalid_response"); }
    if (!["http:","https:"].includes(site.protocol) || site.username || site.password ||
        site.port || site.pathname !== "/" || site.search || site.hash) continue;
    for (const raw of domains) {
      if (normalizedDomain(raw) === normalizedDomain(site.hostname)) matches.get(raw)!.add(m[1]);
    }
  }
  return new Map([...matches].map(([domain,ids]) => [domain,
    ids.size === 1 ? {kind:"match",evidenceUrl:"https://www.wikidata.org/wiki/"+[...ids][0]} :
      ids.size > 1 ? {kind:"ambiguous"} : {kind:"no_match"}
  ]));
}

export async function lookupIdentityHints(domains: string[], fetcher: typeof fetch = fetch): Promise<Map<string, IdentityHint>> {
  const query = identityQuery(domains);
  let response: Response;
  try {
    response = await fetcher(IDENTITY_ENDPOINT, {
      method: "POST",
      headers: {
        "User-Agent": "MyEMemorialIdentityResearch/1.0 (+https://www.myememorial.com/contact)",
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/sparql-results+json",
      },
      body: new URLSearchParams({query}),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
  } catch { throw new IdentitySourceError("unavailable"); }
  if (response.status === 429 || response.status === 503)
    throw new IdentitySourceError("rate_limited", retryDate(response.headers.get("retry-after"), Date.now()));
  if (!response.ok) throw new IdentitySourceError("unavailable");
  try { return parseIdentityHints(domains, await readBounded(response)); }
  catch (err) {
    if (err instanceof IdentitySourceError) throw err;
    throw new IdentitySourceError("invalid_response");
  }
}

export function identityResult(hint: IdentityHint, at: string) {
  return hint.kind === "match" ? {
    status: "needs_review",
    evidence_url: hint.evidenceUrl,
    research_note: "Wikidata exact official-website and US country-property match; independent identity research lead only. Relevance, website permissions and public business contact remain unverified.",
    checked_at: at,
  } : {
    status: "deferred",
    research_note: hint.kind === "ambiguous" ?
      "Wikidata returned multiple identity hints. Requires independent review; not rejected." :
      "No exact US identity match found in Wikidata. Requires another permitted identity source; not rejected.",
    checked_at: at,
  };
}

export type DomainRow = {
  domain: string;
  status: string;
  checked_at: string | null;
  everloved_backlinks: number;
  forevermissed_backlinks: number;
};
export function prioritizeDomains(rows: DomainRow[]): DomainRow[] {
  return rows.filter(row => normalizedDomain(row.domain) !== null).sort((a,b) => {
    const both = (x:DomainRow) => Number(x.everloved_backlinks > 0 && x.forevermissed_backlinks > 0);
    const sum = (x:DomainRow) => x.everloved_backlinks + x.forevermissed_backlinks;
    return both(b)-both(a) || sum(b)-sum(a) || a.domain.localeCompare(b.domain);
  }).slice(0,BATCH_LIMIT);
}
