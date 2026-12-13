const assert = require("node:assert/strict"),
  ts = require("typescript"),
  fs = require("node:fs");
const api = {};
new Function(
  "exports",
  "require",
  ts.transpileModule(fs.readFileSync("lib/outreach/backlinks.ts", "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText,
)(api, require);
const page = "https://example.org/resources";
const target = "https://www.myememorial.com/sample";
const matches = (h) => api.hasLink(h, page, target);
assert(
  matches('<a href="https://myememorial.com/sample/?ref=x#abc">Example</a>'),
);
assert(
  !matches('<a href="https://myememorial.com.evil.example/sample">Wrong</a>'),
);
assert(!matches('<a href="https://www.myememorial.com/other">Other</a>'));
assert(
  !matches(
    '<!-- <a href="' +
      target +
      '"> --><script><a href="' +
      target +
      '"></script>',
  ),
);
assert(!matches('<a href="/sample">Local</a>'));
assert(api.allowedPage(page, "https://www.example.org"));
assert(!api.allowedPage(page, "https://example.com"));
assert(!api.allowedPage("http://example.org/", page));
assert(api.publicAddress("8.8.8.8"));
for (const a of [
  "127.0.0.1",
  "10.0.0.1",
  "169.254.169.254",
  "::1",
  "100.64.0.1",
])
  assert(!api.publicAddress(a));
const active = {
  first_verified_at: "2026-01-01",
  status: "active",
  missing_once: false,
};
const first = { ...active, ...api.resultFor(active, "missing") };
assert.equal(first.status, "unverified");
assert.equal(api.resultFor(first, "blocked").status, "inaccessible");
assert.equal(api.resultFor(first, "unavailable").missing_once, false);
assert.equal(api.resultFor(first, "missing").status, "removed");
assert.equal(api.resultFor(first, "present").status, "active");
assert.equal(
  api.resultFor({ ...first, first_verified_at: null }, "missing").status,
  "unverified",
);
console.log("Backlink checks passed");
