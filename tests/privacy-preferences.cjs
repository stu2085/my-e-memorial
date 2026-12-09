const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync(
  "lib/privacy-preferences.ts", "utf8"
);

const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020
  }
}).outputText;

const exportsObject = {};
new Function("exports", compiled)(exportsObject);

const {
  resolveTrackingPreferences: resolve
} = exportsObject;

const cases = [
  ["US default enabled", "", "US", false, true, true, true],
  ["US default disabled", "", "US", false, false, false, false],
  ["European default denied", "", "DE", false, true, false, false],
  ["UK default denied", "", "GB", false, true, false, false],
  ["Unknown region denied", "", "", false, true, false, false],
  ["Analytics declined", "myem_analytics=denied", "US", false, true, false, true],
  ["Advertising declined", "myem_advertising=denied", "US", false, true, true, false],
  ["Both declined", "myem_analytics=denied; myem_advertising=denied", "US", false, true, false, false],
  ["Analytics explicitly allowed", "myem_analytics=granted", "DE", false, true, true, false],
  ["Advertising explicitly allowed", "myem_advertising=granted", "DE", false, true, false, true],
  ["Both explicitly allowed", "myem_analytics=granted; myem_advertising=granted", "DE", false, true, true, true],
  ["Privacy signal overrides defaults", "", "US", true, true, false, false],
  ["Privacy signal overrides permission", "myem_analytics=granted; myem_advertising=granted", "US", true, true, false, false],
  ["Conflicting analytics preferences", "myem_analytics=granted; myem_analytics=denied", "US", false, true, false, true],
  ["Malformed analytics preference", "myem_analytics=invalid", "US", false, true, false, true],
  ["Unrelated cookies", "other=granted", "DE", false, true, false, false]
];

for (const [
  name, cookies, country, signal,
  defaultAllowed, analytics, advertising
] of cases) {
  assert.deepEqual(
    resolve(cookies, country, signal, defaultAllowed, defaultAllowed),
    {analytics, advertising}
  );

  console.log("PASS " + name);
}

const independentCases = [
  ["US analytics only", "", "US", false, true, false, true, false],
  ["US advertising only", "", "US", false, false, true, false, true],
  ["Analytics decline overrides default", "myem_analytics=denied", "US", false, true, false, false, false],
  ["Privacy signal overrides independent defaults", "", "US", true, true, false, false, false]
];

for (const [
  name, cookies, country, signal,
  analyticsDefault, advertisingDefault,
  analytics, advertising
] of independentCases) {
  assert.deepEqual(
    resolve(cookies, country, signal, analyticsDefault, advertisingDefault),
    {analytics, advertising}
  );

  console.log("PASS " + name);
}

console.log(
  (cases.length + independentCases.length) +
  " privacy preference tests passed."
);
