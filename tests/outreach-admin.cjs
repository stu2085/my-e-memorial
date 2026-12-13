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
  sent_at: "2026-12-14T14:00:00Z",
};
const data = { messages: [sent], settings: { followup_days: 7 }, blocked: [] };
assert.equal(model.followup(data, org), "2026-12-21T14:00:00.000Z");
for (const delivery_state of ["queued", "failed", "bounced"])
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
