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
export type Row = {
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
  followup_due_at?: string;
  research_error?: string;
};
export type Message = {
  id: string;
  organization_id: string;
  direction: string;
  email_type: string;
  status: string;
  delivery_state?: string;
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
};
export type Settings = {
  enabled: boolean;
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
  };
};
export type Data = {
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
export function followup(d: Data, r: Row) {
  const history = d.messages.filter((m) => m.organization_id === r.id);
  if (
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
      m.sent_at &&
      (m.delivery_state === "delivered" ||
        (!m.delivery_state && m.status === "accepted")),
  );
  if (!sent) return "";
  return (
    r.followup_due_at ||
    new Date(
      Date.parse(sent.sent_at) + 86400000 * d.settings.followup_days,
    ).toISOString()
  );
}
