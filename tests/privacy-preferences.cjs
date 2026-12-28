const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function load(path) {
  const code = ts.transpileModule(fs.readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText;
  const exports = {};
  new Function("exports", code)(exports);
  return exports;
}

const { resolveTrackingDecision: resolve, requestTrackingDecision, requestTrackingPreferences } = load("lib/privacy-preferences.ts");
const cases = [
  ["Approved state default enabled", "", "US", "PA", false, true, "PA", true, true],
  ["Master switch off", "", "US", "PA", false, false, "PA", false, false],
  ["No approved state list", "", "US", "PA", false, true, "", false, false],
  ["Unapproved state", "", "US", "WA", false, true, "PA", false, false],
  ["Unknown state", "", "US", "", false, true, "PA", false, false],
  ["Unknown country", "", "", "PA", false, true, "PA", false, false],
  ["International default denied", "", "DE", "PA", false, true, "PA", false, false],
  ["UK default denied", "", "GB", "", false, true, "PA", false, false],
  ["Wildcard not approved", "", "US", "PA", false, true, "*", false, false],
  ["Malformed region not approved", "", "US", "XX", false, true, "XX", false, false],
  ["Approved state list trimmed", "", "US", "PA", false, true, "NY, pa ", true, true],
  ["Analytics declined", "myem_analytics=denied", "US", "PA", false, true, "PA", false, true],
  ["Analytics explicitly allowed internationally", "myem_analytics=granted", "DE", "", false, true, "PA", true, false],
  ["Explicit permission works when master off", "myem_analytics=granted", "US", "PA", false, false, "", true, false],
  ["Explicit advertising permission ignored", "myem_advertising=granted", "DE", "", false, true, "PA", false, false],
  ["Both explicitly allowed but advertising paused", "myem_analytics=granted; myem_advertising=granted", "DE", "", false, false, "", true, false],
  ["Privacy signal overrides defaults", "", "US", "PA", true, true, "PA", false, false],
  ["Privacy signal overrides permissions", "myem_analytics=granted; myem_advertising=granted", "US", "PA", true, true, "PA", false, false],
  ["Conflicting analytics preferences denied", "myem_analytics=granted; myem_analytics=denied", "US", "PA", false, true, "PA", false, true],
  ["Malformed analytics preference denied", "myem_analytics=invalid", "US", "PA", false, true, "PA", false, true],
  ["Unrelated cookies", "other=granted", "DE", "", false, true, "PA", false, false]
];
for (const [name, cookies, country, region, privacySignal, enabled, approved, analytics, analyticsDefaultAllowed] of cases) {
  assert.deepEqual(resolve(cookies, country, region, privacySignal, enabled, approved),
    { analytics, advertising: false, analyticsDefaultAllowed, privacySignal });
  console.log("PASS " + name);
}

const envKeys = ["MYEM_US_ANALYTICS_DEFAULT","MYEM_US_ANALYTICS_STATES","MYEM_US_ADVERTISING_DEFAULT"];
const savedEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
try {
  process.env.MYEM_US_ANALYTICS_DEFAULT = "true";
  process.env.MYEM_US_ANALYTICS_STATES = "PA";
  process.env.MYEM_US_ADVERTISING_DEFAULT = "true"; // obsolete flag cannot enable advertising.
  const url = "https://www.myememorial.com/api/privacy-preferences";
  const headers = { "x-vercel-ip-country":"US", "x-vercel-ip-country-region":"PA", cookie:"myem_advertising=granted" };
  const req = new Request(url, {headers});
  assert.deepEqual(requestTrackingDecision(req), {analytics:true, advertising:false, analyticsDefaultAllowed:true, privacySignal:false});
  assert.deepEqual(requestTrackingPreferences(req), {analytics:true, advertising:false});
  for (const privacyHeader of ["sec-gpc","dnt"]) {
    assert.deepEqual(requestTrackingPreferences(new Request(url, {headers:{...headers,[privacyHeader]:"1"}})), {analytics:false, advertising:false});
  }
  delete process.env.MYEM_US_ANALYTICS_STATES;
  assert.deepEqual(requestTrackingPreferences(req), {analytics:false, advertising:false});
  console.log("PASS request headers, master flag, advertising pause and server parity");
} finally {
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
}

console.log(cases.length + " policy cases plus request integration assertions passed.");
