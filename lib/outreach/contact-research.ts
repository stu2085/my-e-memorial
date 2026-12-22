// Pilot only: read a specifically authorized contact page. Not wired to a cron or database.
// The production adapter must load these records from trusted database tables, use
// DNS-pinned HTTPS/robots/size/time checks, and recheck permission before saving.
type Candidate = { id: string; website_url: string | null; country: string; status: string; qualification_reason?: string | null };
type Permission = {
  candidate_id: string; website_url: string; page_url: string;
  permission_basis: string; reviewed_at: string; expires_at: string;
  revoked_at: string | null; evidence_url: string; review_notes: string;
};
const holdReasons = new Set(["website_terms_permission_required","website_permission_unconfirmed","website_terms_restrict_automation"]);
const bases = new Set(["terms_explicitly_allow","written_permission","owned_website"]);
const role = /^(info|office|admin|administration|marketing|communications|communityrelations|partnerships|outreach|publicrelations|media|contact|hello|general|business)@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/;
function secureUrl(value: string | null) {
  try {
    const u = new URL(value || "");
    if (u.protocol !== "https:" || u.username || u.password || u.port || u.hash ||
        !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname)) return null;
    return u;
  } catch { return null; }
}
const host = (u: URL) => u.hostname.replace(/^www\./,"");
export function permittedContactPage(c: Candidate, p: Permission, now: number) {
  const site = secureUrl(c.website_url), approvedSite = secureUrl(p.website_url), page = secureUrl(p.page_url);
  if (!site || !approvedSite || !page || c.country !== "US" || c.status !== "needs_review" ||
      holdReasons.has(c.qualification_reason || "") || p.candidate_id !== c.id || p.revoked_at !== null ||
      !bases.has(p.permission_basis) || !p.review_notes.trim() || !secureUrl(p.evidence_url) ||
      !(Date.parse(p.reviewed_at) <= now && Date.parse(p.expires_at) > now) ||
      host(site) !== host(approvedSite) || host(site) !== host(page)) return null;
  return page.href;
}
// Only accept actual visible mailto links provided by a safe HTML parser, never
// guess addresses, parse unrelated pages, or choose between multiple mailboxes.
export function contactFromMailto(links: readonly string[], page: string) {
  const u = secureUrl(page);
  if (!u) return null;
  const found = new Set<string>();
  for (const link of links) {
    if (!/^mailto:/i.test(link)) continue;
    const value = link.slice(7).split("?")[0].toLowerCase();
    const m = role.exec(value);
    if (m && m[2] === host(u)) found.add(value);
  }
  return found.size === 1 ? [...found][0] : null;
}
export async function researchContact(
  candidate: Candidate, permission: Permission, now: number,
  readAuthorizedPage: (url: string) => Promise<{kind: "ok"; visibleMailtoLinks: string[]} | {kind:"blocked"|"unavailable"}>,
) {
  const page = permittedContactPage(candidate,permission,now);
  if (!page) return {result:"permission_hold"} as const;
  const read = await readAuthorizedPage(page);
  if (read.kind !== "ok") return {result:"needs_review"} as const;
  const address = contactFromMailto(read.visibleMailtoLinks,page);
  if (!address) return {result:"needs_review"} as const;
  // This is contact evidence only. Identity, relevance, role, suppression,
  // approved templates, reserve, and all existing qualification gates remain.
  return {result:"contact_found",page,address} as const;
}
