export const categories = [
  "funeral_home",
  "hospice",
  "grief_support",
  "genealogy",
  "senior_living",
  "memorial_resource",
];
export const states =
  "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(
    " ",
  );
export type ManualResearch = {
  name?: string; category?: string; state?: string; city?: string;
  website?: string; email?: string; source?: string; contact?: string;
  facebook?: string; notes?: string;
};
// Legacy research provenance is a chronological array used by qualification SQL.
// Keep its original entries (especially index 0) intact; do not change its shape.
const provenanceRecord=(value:unknown): value is Record<string,unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
export function manualResearchFromProvenance(value:unknown):ManualResearch|null {
  const entries=Array.isArray(value)?[...value].reverse():[value];
  for(const entry of entries){
    if(provenanceRecord(entry)&&provenanceRecord(entry.manual_research))
      return entry.manual_research as ManualResearch;
  }
  return null;
}
export function withManualResearchProvenance(prior:unknown,manual_research:ManualResearch):unknown {
  if(Array.isArray(prior))return [...prior,{manual_research}];
  if(prior===null||provenanceRecord(prior))return {...(prior??{}),manual_research};
  throw new Error("Unrecognized research provenance");
}
export type Row = {
  manual_research?: ManualResearch | null;
  candidate_updated_at?: string;
  id: string;
  organization_name: string;
  organization_type: string;
  city: string;
  state: string;
  website_url: string;
  status: string;
  contact_email?: string;
  contact_name?: string;
  contact_source_url?: string;
  contact_verified_at?: string;
  review_version?: string;
  review_state?: string;
  draft_subject?: string;
  draft_body?: string;
  relevance_reason?: string;
  resource_page_url?: string;
  manual_followup_date?: string;
  manual_followup_group?: string;
  followup_due_at?: string;
  research_error?: string;
  qualification_reason?: string | null;
  delivery_status?: DeliveryStatus;
  delivery_reason?: string;
};
// Unresolved research includes hold labels and pending evidence; never changes approval eligibility.
export function researchNeedsReview(r: Pick<Row, "status">) {
  return r.status === "pending" || r.status === "needs_review";
}
export function manualContactReview(r: Pick<Row, "status" | "qualification_reason" | "research_error">) {
  return r.status === "needs_review" && [
    "review_mailbox","role_mailbox_unverified","website_terms_permission_required",
    "website_permission_unconfirmed","website_terms_restrict_automation",
  ].includes(r.qualification_reason || r.research_error || "");
}
export const researchStatusOptions = [
  "pending", "needs_review", "permission_hold", "processed", "doesn't qualify", "unsubscribed",
  "invalid_email", "invalid_domain", "hard_bounce", "temporary_delivery_failure", "delivery_expired", "delivery_blocked", "delivery_failure", "delivered",
];
// Presentation only: never change persisted decisions or qualification eligibility.
export function researchStatus(r: Pick<Row, "status" | "qualification_reason" | "delivery_status">) {
  if (r.status === "rejected") return "doesn't qualify";
  if (r.status === "needs_review" && [
    "website_terms_permission_required",
    "website_permission_unconfirmed",
    "website_terms_restrict_automation",
  ].includes(r.qualification_reason || "")) return "permission_hold";
  if (r.status === "unsubscribed") return r.status;
  return r.delivery_status || r.status;
}
export type CompetitorDomain = {
  domain: string;
  website_url: string | null;
  status: string;
  research_note: string | null;
  evidence_url: string | null;
  checked_at: string | null;
  everloved_backlinks: number;
  forevermissed_backlinks: number;
  contact_discovery?: {outcome:string;completed_at:string|null;facebook_url:string|null;failure_detail?:string|null}|null;
};
export const manualFacebookStatus = "requires_manual_facebook_approval";
export const locationReviewStatus = "us_location_unconfirmed";
export const accessRestrictedStatus = "access_restricted_manual_needed";
export const relevanceUnverifiedStatus = "relevance_unverified";
export const manualBacklinkStatuses = [accessRestrictedStatus, manualFacebookStatus];
export function competitorDomainStatus(r: CompetitorDomain, existingDomains: ReadonlySet<string> = new Set()) {
  const unresolved = ["pending", "needs_review", "deferred"].includes(r.status);
  if (!unresolved) return r.status;
  if (existingDomains.has(r.domain.toLowerCase().replace(/^www\./, ""))) return "existing_prospect";
  const attempt = r.contact_discovery;
  if (attempt?.outcome === "invalid_source" && ["confirmed_outside_us","confirmed_unrelated"].includes(attempt.failure_detail||"")) return "ineligible";
  if (!attempt?.completed_at) return r.status;
  const confirmed=attempt.failure_detail?.split(":")[0]==="relevance_confirmed_us";
  // A backlink and a website access problem are not evidence of business relevance.
  // Preserve all raw sources and historic dispositions, but only confirmed US
  // organizations can enter contact-related manual review.
  if (attempt.outcome==="policy_hold") return "policy_hold";
  if (!confirmed) return attempt.failure_detail?.startsWith("relevance_confirmed_identity_unverified") ? locationReviewStatus : relevanceUnverifiedStatus;
  if (attempt.outcome==="no_published_contact") return manualFacebookStatus;
  if (["unavailable","permission_unconfirmed","contact_unavailable","ambiguous_contact"].includes(attempt.outcome)) return accessRestrictedStatus;
  return r.status;
}
export const competitorDomainStatuses = [
  "pending", "needs_review", "deferred", relevanceUnverifiedStatus, locationReviewStatus, "policy_hold", accessRestrictedStatus, manualFacebookStatus, "qualified", "existing_prospect", "duplicate", "ineligible",
];
export type CompetitorDomainSort = "recent" | "domain" | "status";
export function filterCompetitorDomains(
  domains: CompetitorDomain[], search: string, status: string, sort: CompetitorDomainSort,
  existingDomains: ReadonlySet<string> = new Set(),
) {
  const words = search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const rank = (r: CompetitorDomain) => {
    const i = competitorDomainStatuses.indexOf(competitorDomainStatus(r, existingDomains));
    return i < 0 ? competitorDomainStatuses.length : i;
  };
  const checked = (r: CompetitorDomain) => Date.parse(r.checked_at || "") || 0;
  return domains.filter((r) => {
    const haystack = [r.domain, r.website_url, r.research_note].join(" ").toLowerCase();
    return (!status || competitorDomainStatus(r, existingDomains) === status) && words.every((word) => haystack.includes(word));
  }).sort((a, b) => (
    (sort === "recent" ? checked(b) - checked(a) : sort === "status" ? rank(a) - rank(b) : 0)
      || a.domain.localeCompare(b.domain)
  ));
}
export type Message = {
  id: string;
  organization_id: string;
  to_email?: string;
  direction: string;
  response_category?: string;
  email_type: string;
  status: string;
  delivery_state?: string;
  bulko_event?: string;
  delivery_confirmed_at?: string;
  subject: string;
  body: string;
  sent_at: string;
  received_at: string;
  created_at: string;
  error_message: string;
};
export type Link = {
  id: string;
  organization_id: string;
  source_url: string;
  destination_url: string;
  status: string;
  last_checked_at: string;
  first_verified_at?: string;
  last_seen_at?: string;
  removed_at?: string;
  check_permission?: string;
  permission_until?: string;
  check_note?: string;
  check_version: string;
  check_history?: { at: string; status: string; note: string }[];
};
export type Settings = {
  enabled: boolean;
  auto_approve: boolean;
  bulko_configured?: boolean;
  bulko_test_at?: string;
  bulko_matched_at?: string;
  bulko_unmatched_at?: string;
  reply_checked_at?: string;
  reply_check_failed_at?: string;
  daily_new_limit: number;
  followup_days: number;
  updated_at: string;
  business_mailing_address: string;
  sender_name: string;
  business_name: string;
  unsubscribe_footer: string;
  research_geography: {
    totals: Record<string, number>;
    rotation: string[];
    start: string;
    weekly_multiplier?: number;
    weekly_multiplier_start?: string;
  };
};
export type TestMessage = {
  id: string;
  recipient: string;
  subject: string;
  status: string;
  created_at: string;
  accepted_at: string | null;
  delivery_confirmed_at: string | null;
  bulko_event: string | null;
};
export type Data = {
  dashboardCounts?: { approved_sent: number; approved_remaining: number; approved_sent_today?: number } | null;
  domainQueue?: { unreviewed: number; on_hold: number } | null;
  testRecipients?: {key: string; address: string}[];
  testHistory?: TestMessage[];
  partners: import("../../../lib/partners").Partner[];
  orgs: Row[];
  candidates: Row[];
  messages: Message[];
  links: Link[];
  settings: Settings;
  blocked: {
    email_address: string;
    organization_id: string;
    reason: string;
    created_at: string;
  }[];
  templates: {
    organization_type: string;
    email_type: string;
    body_template: string;
    subject_template: string;
  }[];
};

// Delivery labels are derived only from recorded outcomes for the current address.
// Bulko documents hard as an address that does not exist; soft may include policy rejections.
export type DeliveryStatus = "invalid_email" | "invalid_domain" | "hard_bounce" | "temporary_delivery_failure" | "delivery_expired" | "delivery_blocked" | "delivery_failure" | "delivered";
type DeliveryLabel = { delivery_status: DeliveryStatus; delivery_reason: string };
export function deliveryLabel(m: Message): DeliveryLabel | undefined {
  if (m.direction !== "outgoing") return;
  if (m.bulko_event === "unsubscribed" || m.bulko_event === "complained") return;
  const state = m.delivery_state || m.status;
  if (state === "delivered") return { delivery_status: "delivered", delivery_reason: "Delivery confirmed by provider." };
  if (state === "failed") return { delivery_status: "delivery_failure", delivery_reason: "Submission failed; mailbox validity is unknown." };
  if (state !== "bounced") return;
  const reason = (m.error_message || "").trim().toLowerCase();
  const bounce = reason.startsWith("bulko bounce:") ? reason.slice("bulko bounce:".length).trim() : "";
  const bounceType = bounce.split(/\s+/)[0];
  const codes = bounce.split(/\s+/).slice(1).filter(x => /^[45]\d{2}$/.test(x) || /^[45]\.\d{1,3}\.\d{1,3}$/.test(x));
  const detail = codes.length ? " SMTP " + codes.join(" ") + "." : "";
  if (/(?:^|\s)5\.1\.1(?:\s|$)/.test(bounce) || ["invalid_email", "mailbox_not_found", "user_unknown"].includes(bounceType))
    return { delivery_status: "invalid_email", delivery_reason: "Provider reported that the mailbox does not exist." + detail };
  if (/(?:^|\s)5\.1\.2(?:\s|$)/.test(bounce) || bounceType === "invalid_domain")
    return { delivery_status: "invalid_domain", delivery_reason: "Provider reported an invalid destination domain." + detail };
  if (bounceType === "hard") return { delivery_status: "invalid_email", delivery_reason: "Bulko classified this as a hard bounce (invalid address)." + (detail || " Detailed SMTP reason not stored.") };
  if (["block", "blocked"].includes(bounceType) || /(?:^|\s)5\.7\.\d+(?:\s|$)/.test(bounce))
    return { delivery_status: "delivery_blocked", delivery_reason: "Provider reported a policy or delivery block." + detail };
  if (bounceType === "soft") return { delivery_status: "temporary_delivery_failure", delivery_reason: (/(?:^|\s)4\.2\.2(?:\s|$)/.test(bounce) ? "Mailbox full." : "Bulko soft bounce: temporary or policy rejection.") + detail };
  if (bounceType === "expired") return { delivery_status: "delivery_expired", delivery_reason: "Delivery attempts expired; mailbox validity is unknown." + detail };
  return { delivery_status: "delivery_failure", delivery_reason: "Bounce reported; specific cause not established." };
}
export function withDeliveryStatuses(orgs: Row[], candidates: Row[], messages: Message[]) {
  const email = (value?: string) => (value || "").trim().toLowerCase();
  const host = (value?: string) => {
    try { return new URL(url(value)).hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, ""); }
    catch { return ""; }
  };
  const latest = new Map<string, { label: DeliveryLabel; time: number; id: string }>();
  const byId = new Map(orgs.map(o => [o.id,o]));
  for (const m of messages) {
    const o = byId.get(m.organization_id);
    if (!o || !email(o.contact_email) || email(m.to_email) !== email(o.contact_email)) continue;
    const label = deliveryLabel(m);
    if (!label) continue;
    const time = Date.parse(m.sent_at || m.created_at || "");
    if (!Number.isFinite(time)) continue;
    const old = latest.get(o.id);
    if (!old || time > old.time || (time === old.time && m.id > old.id)) latest.set(o.id,{label,time,id:m.id});
  }
  const enriched = orgs.map(o => ({ ...o, ...latest.get(o.id)?.label }));
  const byHost = new Map<string, Row[]>();
  for (const o of enriched) {
    const domain = host(o.website_url);
    if (domain) byHost.set(domain,[...(byHost.get(domain) || []),o]);
  }
  const matchingOrg = (c: Row) => {
    const matches = byHost.get(host(c.website_url));
    return matches?.length === 1 ? matches[0] : undefined;
  };
  const mapped = candidates.map(c => {
    const o = matchingOrg(c);
    return o?.delivery_status ? { ...c, delivery_status:o.delivery_status, delivery_reason:o.delivery_reason } : c;
  });
  return { orgs: enriched, candidates: mapped };
}

// The reply worker already records the unsubscribe and suppresses sending.
// Reflect that durable evidence in the research list without rewriting a
// candidate's original qualification outcome. Match only the website host
// (ignoring ordinary www), never an organization name or a partial domain.
export function withResearchUnsubscribeStatuses(d: Data): Data {
  const optedOutIds = new Set(d.messages
    .filter((m) => (m.direction === "incoming" && m.response_category === "unsubscribe") || (m.direction === "outgoing" && m.bulko_event === "unsubscribed"))
    .map((m) => m.organization_id));
  for (const s of d.blocked) {
    if (["opt-out by email","bulko: unsubscribed"].includes(s.reason?.trim().toLowerCase() || "") && s.organization_id)
      optedOutIds.add(s.organization_id);
  }
  const host = (value?: string) => {
    try { return new URL(url(value)).hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, ""); }
    catch { return ""; }
  };
  const optedOutDomains = new Set(d.orgs
    .filter((o) => optedOutIds.has(o.id))
    .map((o) => host(o.website_url)).filter(Boolean));
  return {
    ...d,
    candidates: d.candidates.map((c) => optedOutDomains.has(host(c.website_url))
      ? { ...c, status: "unsubscribed" }
      : c),
  };
}
export function url(value?: string) {
  try {
    const u = new URL(value || "");
    if (
      ["https:", "http:"].includes(u.protocol) &&
      !u.username &&
      !u.password &&
      u.hostname.includes(".")
    )
      return u.href;
  } catch {}
  return "";
}
// The geography inputs remain 100 distribution weights. The database scales
// allocated targets, not the weights or sending settings.
export function researchAllocation(geo: Settings["research_geography"]) {
  const multiplier = geo.weekly_multiplier === 3 ? 3 : 1;
  return { multiplier, weeklySlots: 25 * multiplier, fourWeekSlots: 100 * multiplier };
}
export function allocate(totals: Record<string, number>) {
  const weeks = Array.from({ length: 4 }, () => ({}) as Record<string, number>);
  let offset = 0;
  for (const [state, n] of Object.entries(totals)) {
    for (const w of weeks) w[state] = Math.floor(n / 4);
    for (let i = 0; i < n % 4; i++) weeks[offset++ % 4][state]++;
  }
  return weeks;
}
export function suppressed(d: Data, r: Row) {
  return (
    d.blocked.some(
      (s) =>
        s.organization_id === r.id ||
        s.email_address.toLowerCase() === r.contact_email?.trim().toLowerCase(),
    ) || r.status === "suppressed"
  );
}
// Review labels reflect historical outreach independently of letter review status.
export function letterReviewStatus(d: Data, r: Row) {
  if (suppressed(d, r)) return "suppressed";
  if (r.status === "contacted") return "previously_contacted";
  if (["responded", "interested", "backlink_added", "no_response"].includes(r.status)) return r.status;
  return r.review_state || "draft";
}

// Legacy contacts without a recorded message or pending follow-up may have
// their contact information refreshed, but never return to the approval queue.
export function historicalContactEditable(d: Data, r: Row) {
  return r.status === "contacted" && r.review_state === "draft" &&
    !suppressed(d, r) && !r.followup_due_at && !r.manual_followup_date &&
    !d.messages.some((m) => m.organization_id === r.id);
}

export function followup(d: Data, r: Row) {
  const history = d.messages.filter((m) => m.organization_id === r.id);
  if (
    r.manual_followup_date ||
    d.links?.some(
      (l) =>
        l.organization_id === r.id &&
        (l.status === "active" || l.first_verified_at),
    ) ||
    suppressed(d, r) ||
    [
      "responded",
      "interested",
      "declined",
      "backlink_added",
      "no_response",
    ].includes(r.status) ||
    history.some(
      (m) =>
        m.direction === "incoming" ||
        m.email_type === "followup" ||
        ["failed", "bounced", "cancelled", "uncertain"].includes(
          m.delivery_state || m.status,
        ),
    )
  )
    return "";
  const sent = history.find(
    (m) =>
      m.email_type === "initial" &&
      m.direction === "outgoing" &&
      m.sent_at &&
      m.status === "accepted" &&
      m.delivery_state === "delivered" &&
      m.delivery_confirmed_at,
  );
  if (!sent?.delivery_confirmed_at) return "";
  return new Date(
    Date.parse(sent.delivery_confirmed_at) +
      86400000 * d.settings.followup_days,
  ).toISOString();
}

// The API supplies only approved templates. This selector grants no permissions.
export function routineDraft(d: Data, r: Row) {
  if (
    r.review_state !== "draft" ||
    !["candidate", "needs_review", "eligible"].includes(r.status) ||
    !r.contact_verified_at ||
    !url(r.contact_source_url) ||
    !r.contact_email?.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/) ||
    !r.organization_name.trim() ||
    suppressed(d, r) ||
    d.messages.some((m) => m.organization_id === r.id) ||
    d.orgs.some(
      (o) =>
        o.id !== r.id &&
        o.contact_email?.trim().toLowerCase() ===
          r.contact_email?.trim().toLowerCase(),
    )
  )
    return false;
  const fields: Record<string, string> = {
    "[Contact Name]": r.contact_name?.trim() || "Team",
    "[Organization Name]": r.organization_name.trim(),
  };
  if (Object.values(fields).some((v) => /[\r\n\[\]]/.test(v))) return false;
  const render = (s: string) =>
    s
      .replace(/\[Contact Name\]|\[Organization Name\]/g, (k) => fields[k])
      .replaceAll("**", "")
      .replace(/\r\n/g, "\n")
      .trim();
  for (const kind of ["initial", "followup"]) {
    const matches = d.templates.filter(
      (t) =>
        t.organization_type === r.organization_type && t.email_type === kind,
    );
    if (matches.length !== 1) return false;
    const subject = render(matches[0].subject_template),
      body = render(matches[0].body_template);
    if (
      !subject ||
      !body ||
      /[\r\n]/.test(subject) ||
      /[\[\]]/.test(subject + body)
    )
      return false;
    if (
      kind === "initial" &&
      (r.draft_subject?.trim() !== subject ||
        r.draft_body?.replace(/\r\n/g, "\n").trim() !== body)
    )
      return false;
  }
  return true;
}

export function outreachProgress(d: Data) {
  const active = d.links.filter((l) => l.status === "active");
  const verified = new Set(
    d.links
      .filter((l) => l.status === "active" || l.first_verified_at)
      .map((l) => l.organization_id),
  );
  const replied = new Set<string>();
  const first = new Map<string, string>(),
    last = new Map<string, string>();
  const emails = new Set<string>();
  const held = new Set<string>();
  for (const m of d.messages) {
    const id = m.organization_id;
    if (m.direction === "incoming") {
      replied.add(id);
      continue;
    }
    if (m.direction !== "outgoing") continue;
    if (
      ["failed", "bounced", "uncertain"].includes(m.delivery_state || m.status)
    )
      held.add(id);
    if (
      !m.sent_at ||
      m.status !== "accepted" ||
      (m.delivery_state && m.delivery_state !== "delivered")
    )
      continue;
    if (m.email_type === "initial") first.set(id, m.sent_at);
    if (m.email_type === "followup") {
      last.set(id, m.sent_at);
      emails.add(m.id);
    }
  }
  const contacted = d.orgs
    .flatMap((r) => {
      const follow = last.get(r.id) || r.manual_followup_date;
      const initial = first.get(r.id);
      const answered =
        replied.has(r.id) ||
        ["responded", "interested", "declined"].includes(r.status);
      if (
        !initial &&
        !follow &&
        !answered &&
        !["contacted", "no_response"].includes(r.status)
      )
        return [];
      if (r.manual_followup_group)
        emails.add("manual:" + r.manual_followup_group);
      const waiting =
        !answered &&
        !held.has(r.id) &&
        !verified.has(r.id) &&
        r.status !== "backlink_added" &&
        !suppressed(d, r);
      return [{ r, initial, follow, waiting, answered }];
    })
    .sort((a, b) => a.r.organization_name.localeCompare(b.r.organization_name));
  return {
    active,
    contacted,
    followed: contacted.filter((c) => c.follow),
    waiting: contacted.filter((c) => c.waiting),
    emailCount: emails.size,
  };
}

