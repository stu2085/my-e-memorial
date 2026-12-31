// Run from the repository root with node tests/outreach-admin.cjs
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const source = fs.readFileSync("app/admin/outreach/model.ts", "utf8");
const model = {};
new Function(
  "exports",
  ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
)(model);
const totals = {
  NY: 20,
  FL: 12,
  PA: 10,
  GA: 9,
  NC: 8,
  IN: 7,
  NJ: 6,
  OH: 5,
  TX: 5,
  IL: 5,
  CA: 5,
  OTHER: 8,
};
const baseGeo = { totals, rotation: [], start: "2026-12-14" };
assert.deepEqual(model.researchAllocation(baseGeo), { multiplier: 1, weeklySlots: 25, fourWeekSlots: 100 });
assert.deepEqual(model.researchAllocation({ ...baseGeo, weekly_multiplier: 3, weekly_multiplier_start: "2026-12-21" }), { multiplier: 3, weeklySlots: 75, fourWeekSlots: 300 });
assert.deepEqual(model.researchAllocation({ ...baseGeo, weekly_multiplier: 4 }), { multiplier: 1, weeklySlots: 25, fourWeekSlots: 100 });
const weeks = model.allocate(totals);
assert.ok(
  weeks.every((w) => Object.values(w).reduce((a, b) => a + b, 0) === 25),
);
for (const [key, n] of Object.entries(totals))
  assert.equal(
    weeks.reduce((a, w) => a + w[key], 0),
    n,
  );
assert.equal(model.url("javascript:alert(1)"), "");
const org = { id: "1", contact_email: "test@example.org" };
const sent = {
  organization_id: "1",
  email_type: "initial",
  direction: "outgoing",
  status: "accepted",
  sent_at: "2026-12-14T13:00:00Z",
  delivery_state: "delivered",
  delivery_confirmed_at: "2026-12-14T14:00:00Z",
};
const data = { messages: [sent], settings: { followup_days: 7 }, blocked: [] };
assert.equal(model.followup(data, org), "2026-12-21T14:00:00.000Z");
for (const delivery_state of [undefined, "queued", "failed", "bounced"])
  assert.equal(
    model.followup({ ...data, messages: [{ ...sent, delivery_state }] }, org),
    "",
  );
for (const change of [{ direction: "incoming" }, { email_type: "followup" }])
  assert.equal(
    model.followup({ ...data, messages: [sent, { ...sent, ...change }] }, org),
    "",
  );
assert.equal(
  model.followup(
    { ...data, blocked: [{ email_address: "TEST@example.org" }] },
    org,
  ),
  "",
);
console.log("Outreach model checks passed");
{
  const r = {
    id: "a",
    organization_name: "Example",
    organization_type: "hospice",
    review_state: "draft",
    status: "needs_review",
    contact_verified_at: "2026-12-13",
    contact_email: "office@example.org",
    contact_source_url: "https://example.org/contact",
    draft_subject: "For Example",
    draft_body: "Dear Team",
  };
  const d = {
    orgs: [r],
    messages: [],
    blocked: [],
    templates: ["initial", "followup"].map((email_type) => ({
      email_type,
      organization_type: "hospice",
      subject_template: "For [Organization Name]",
      body_template: "Dear [Contact Name]",
    })),
  };
  assert.equal(model.routineDraft(d, r), true);
  for (const change of [
    { draft_body: "edited" },
    { contact_verified_at: null },
    { status: "declined" },
    { review_state: "approved" },
  ])
    assert.equal(model.routineDraft(d, { ...r, ...change }), false);
  for (const change of [
    { templates: d.templates.slice(0, 1) },
    { templates: [...d.templates, ...d.templates] },
    { messages: [{ organization_id: "a" }] },
    { blocked: [{ organization_id: "a" }] },
    { orgs: [r, { ...r, id: "b" }] },
  ])
    assert.equal(model.routineDraft({ ...d, ...change }, r), false);
}
{
  const company = { ...org, organization_name: "Example", status: "contacted" };
  const follow = {
    ...sent,
    id: "follow",
    email_type: "followup",
    sent_at: "2026-12-21T14:00:00Z",
  };
  const sample = {
    ...data,
    orgs: [company],
    links: [],
    messages: [sent, follow],
  };
  const before = model.outreachProgress(sample);
  assert.equal(before.waiting[0].follow, follow.sent_at);
  assert.equal(before.contacted.length, 1);
  assert.equal(before.emailCount, 1);
  for (const state of ["queued", "bounced", "failed"])
    assert.equal(
      model.outreachProgress({
        ...sample,
        messages: [sent, { ...follow, delivery_state: state }],
      }).followed.length,
      0,
    );
  const active = { organization_id: company.id, status: "active" };
  const after = model.outreachProgress({ ...sample, links: [active, active] });
  assert.equal(after.waiting.length, 0);
  assert.equal(after.followed.length, 1);
  assert.equal(after.active.length, 2);
  assert.equal(model.followup({ ...data, links: [active] }, company), "");
  assert.equal(
    model.outreachProgress({
      ...sample,
      messages: [sent, { ...follow, direction: "incoming" }],
    }).waiting.length,
    0,
  );
  assert.equal(
    model.outreachProgress({
      ...sample,
      blocked: [{ organization_id: company.id }],
    }).waiting.length,
    0,
  );
  const batch = model.outreachProgress({
    ...sample,
    messages: [],
    orgs: ["a", "b", "c"].map((id) => ({
      ...company,
      id,
      status: "responded",
      manual_followup_date: "2026-12-13",
      manual_followup_group: "single",
    })),
  });
  assert.equal(batch.emailCount, 1);
  assert.equal(batch.followed.length, 3);
  assert.equal(batch.contacted.length, 3);
  assert.equal(batch.waiting.length, 0);
  console.log("Outreach counts and list transitions passed");
}

{
  const candidates = [
    { id: "processed", status: "processed", website_url: "https://www.example.org/" },
    { id: "pending", status: "pending", website_url: "https://EXAMPLE.org/path" },
    { id: "other", status: "needs_review", website_url: "https://other.org/" },
    { id: "lookalike", status: "pending", website_url: "https://example.org.other.org" },
    { id: "unknown", status: "pending", website_url: "" },
  ];
  const orgs = [
    { id: "one", website_url: "https://example.org/", status: "suppressed" },
    { id: "two", website_url: "https://other.org/", status: "suppressed" },
    { id: "three", website_url: "", status: "suppressed" },
  ];
  const unsubscribe = { organization_id: "one", direction: "incoming", response_category: "unsubscribe" };
  const d = {
    candidates, orgs,
    messages: [unsubscribe, { ...unsubscribe, organization_id: "three" }],
    blocked: [{ organization_id: "two", reason: "Hard bounce" }],
  };
  const result = model.withResearchUnsubscribeStatuses(d);
  assert.deepEqual(result.candidates.map(model.researchStatus), ["unsubscribed", "unsubscribed", "needs_review", "pending", "pending"]);
  assert.equal(candidates[0].status, "processed"); // preserve stored research history
  assert.deepEqual(result.orgs, orgs); // no change to actual send protection
  assert.ok(model.researchStatusOptions.includes("unsubscribed"));
  // An earlier opt-out remains visible even after a subsequent normal reply.
  assert.equal(model.withResearchUnsubscribeStatuses({ ...d, messages: [...d.messages, { ...unsubscribe, response_category: "interested" }] }).candidates[0].status, "unsubscribed");
  // Outgoing quoted footers, unrelated replies and non-email suppressions do not qualify.
  assert.equal(model.withResearchUnsubscribeStatuses({ ...d, messages: [{ ...unsubscribe, direction: "outgoing" }] }).candidates[0].status, "processed");
  assert.equal(model.withResearchUnsubscribeStatuses({ ...d, messages: [{ ...unsubscribe, response_category: "declined" }] }).candidates[0].status, "processed");
  assert.equal(model.withResearchUnsubscribeStatuses({ ...d, messages: [], blocked: [{ organization_id: "one", reason: "Opt-out by email" }] }).candidates[0].status, "unsubscribed");
  console.log("Research unsubscribe status checks passed");
}

{
  const domains = [
    { domain: "online-memorial-guide.example", status: "needs_review", research_note: "US operator unverified", checked_at: "2026-12-29T03:00:00Z" },
    { domain: "royerfuneralhome.example", status: "needs_review", research_note: "No verified email", checked_at: "2026-12-29T04:00:00Z" },
    { domain: "a.example", status: "pending", research_note: null, checked_at: null },
    { domain: "b.example", status: "ineligible", research_note: "Irrelevant", checked_at: "2026-12-28T04:00:00Z" },
  ];
  const names = (search, status, sort) => model.filterCompetitorDomains(domains, search, status, sort).map(r => r.domain);
  assert.deepEqual(names("Royer Funeral Home", "", "recent"), ["royerfuneralhome.example"]);
  assert.deepEqual(names("online memorial guide", "needs_review", "recent"), ["online-memorial-guide.example"]);
  assert.deepEqual(names("verified email", "", "domain"), ["royerfuneralhome.example"]);
  assert.deepEqual(names("", "needs_review", "recent"), ["royerfuneralhome.example", "online-memorial-guide.example"]);
  assert.deepEqual(names("", "", "status"), ["a.example", "online-memorial-guide.example", "royerfuneralhome.example", "b.example"]);
  assert.deepEqual(names("", "pending", "domain"), ["a.example"]);
  assert.deepEqual(names("nonexistent", "", "recent"), []);
  assert.equal(domains[0].domain, "online-memorial-guide.example");
  console.log("Competitor domain search, status and sort checks passed");
}

// Exercise the actual route with a read-only fake Supabase client: admin-only,
// stable pagination across >500 rows, errors do not masquerade as empty lists.
(async () => {
  const routeSource = fs.readFileSync("app/api/admin/outreach/route.ts", "utf8");
  const adminEmail = routeSource.match(/const ADMIN_EMAIL = "([^"]+)"/)[1];
  const fakeRows = Array.from({ length: 501 }, (_, i) => ({ domain: `site-${String(i).padStart(3, "0")}.example`, status: "pending" }));
  const calls = [];
  let queryError = false;
  const fakeDb = {
    auth: { getUser: async (token) => ({ data: { user: { email: token === "admin" || token === "unconfirmed" ? adminEmail : "other@example.org", email_confirmed_at: token === "unconfirmed" ? null : "2026-12-30" } }, error: null }) },
    from(table) {
      assert.equal(table, "outreach_competitor_domains");
      return { select(fields) {
        assert.ok(fields.includes("domain,website_url,status,research_note,evidence_url,checked_at"));
        assert.ok(!fields.includes("contact_email"));
        return { order(column) {
          assert.equal(column, "domain");
          return { async range(first, last) {
            calls.push([first, last]);
            return queryError ? { error: Error("read failed") } : { data: fakeRows.slice(first, last + 1), error: null };
          } };
        } };
      } };
    },
  };
  const route = {};
  const modules = {
    "next/server": { NextResponse: { json: (body, options) => new Response(JSON.stringify(body), options) } },
    "@supabase/supabase-js": { createClient: () => fakeDb },
    "../../../admin/outreach/model": model,
    "../../../../lib/partners": {}, "../../../../lib/outreach/smtp": {}, "../../../../lib/outreach/test-mail": {},
  };
  const transpiled = ts.transpileModule(routeSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("require", "exports", transpiled)((name) => { assert.ok(name in modules, name); return modules[name]; }, route);
  const oldUrl = process.env.NEXT_PUBLIC_SUPABASE_URL, oldKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fake-test-key";
  const execute = (token) => route.POST(new Request("https://example.invalid/api/admin/outreach", {
    method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ action: "competitorDomains" }),
  }));
  try {
    assert.equal((await execute()).status, 401);
    assert.equal((await execute("other")).status, 403);
    assert.equal((await execute("unconfirmed")).status, 403);
    assert.equal(calls.length, 0);
    const response = await execute("admin");
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    assert.deepEqual((await response.json()).domains, fakeRows);
    assert.deepEqual(calls, [[0, 499], [500, 999]]);
    queryError = true;
    assert.equal((await execute("admin")).status, 500);
    console.log("Competitor domains API authentication and read-only pagination checks passed");
  } finally {
    if (oldUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = oldKey;
  }
})().catch(e => { console.error(e); process.exitCode = 1; });

{
  const org = {id:"one",website_url:"https://www.example.org/",contact_email:"info@example.org",status:"suppressed"};
  const candidate = {id:"c",website_url:"https://example.org/",status:"processed"};
  const message = { id:"m",organization_id:"one",direction:"outgoing",to_email:"Info@Example.org",status:"accepted",delivery_state:"bounced",error_message:"Bulko bounce: hard",sent_at:"2026-12-31T10:00:00Z" };
  const result = (messages,orgs=[org],candidates=[candidate]) => model.withDeliveryStatuses(orgs,candidates,messages);
  assert.equal(model.researchStatus(result([message]).candidates[0]),"invalid_email");
  assert.ok(model.researchStatusOptions.includes("invalid_email"));
  assert.ok(model.researchStatusOptions.includes("hard_bounce"));
  assert.equal(result([message]).candidates[0].status,"processed");
  for (const [reason,status] of [["soft","temporary_delivery_failure"],["expired","delivery_expired"],["5.1.1","invalid_email"],["5.1.2","invalid_domain"],["5.7.1","delivery_blocked"],["block","delivery_blocked"],["unknown","delivery_failure"]]) {
    assert.equal(model.researchStatus(result([{...message,error_message:"Bulko bounce: "+reason}]).candidates[0]),status);
  }
  const full=result([{...message,error_message:"Bulko bounce: soft 452 4.2.2"}]).candidates[0];
  assert.equal(model.researchStatus(full),"temporary_delivery_failure");
  assert.match(full.delivery_reason,/Mailbox full.*452 4\.2\.2/);
  assert.equal(model.researchStatus(result([{...message,error_message:"Bulko bounce: hard 550 5.1.2"}]).candidates[0]),"invalid_domain");
  assert.equal(model.researchStatus(result([{...message,error_message:"Bulko bounce: soft 550 5.7.1"}]).candidates[0]),"delivery_blocked");
  assert.equal(model.researchStatus(result([{...message,to_email:"old@example.org"}]).candidates[0]),"processed");
  assert.equal(model.researchStatus(result([{...message,direction:"incoming"}]).candidates[0]),"processed");
  assert.equal(model.researchStatus(result([message],[org,{...org,id:"two"}]).candidates[0]),"processed");
  assert.equal(model.researchStatus(result([message],[org],[{...candidate,website_url:"https://example.org.other.net"}]).candidates[0]),"processed");
  assert.equal(model.researchStatus(result([message,{...message,id:"m2",sent_at:"2026-12-31T12:00:00Z",delivery_state:"delivered"}]).candidates[0]),"delivered");
  assert.equal(model.researchStatus({...result([message]).candidates[0],status:"unsubscribed"}),"unsubscribed");
  assert.equal(model.researchStatus({...result([message]).candidates[0],status:"needs_review",qualification_reason:"website_terms_permission_required"}),"permission_hold");
  console.log("Delivery status checks passed");
}
