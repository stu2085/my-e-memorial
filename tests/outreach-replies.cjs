const assert = require("node:assert/strict");
const ts = require("typescript");
const source = require("node:fs").readFileSync(
  "lib/outreach/replies.ts",
  "utf8",
);
const classifier = {};
new Function(
  "exports",
  ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
)(classifier);
for (const [body, expected] of [
  ["Please remove us from the list", "unsubscribe"],
  ["I want to unsubscribe", "unsubscribe"],
  ["STOP", "unsubscribe"],
  ["Please don’t email me", "unsubscribe"],
  ["Take me off this list", "unsubscribe"],
  ["I am interested\n> Reply unsubscribe", "interested"],
  ["Yes\nFrom: Mike\nUnsubscribe", "review"],
  ["Not interested", "review"],
  ["Do not unsubscribe me", "review"],
  ["Thanks\nIf you prefer not to receive messages reply unsubscribe", "review"],
  ["Please send more information", "interested"],
]) {
  assert.equal(
    classifier.classifyReply("Re: family resources", body, false).category,
    expected,
    body,
  );
}
assert.equal(
  classifier.classifyReply("Unsubscribe", "", false).category,
  "unsubscribe",
);
assert.equal(
  classifier.classifyReply("Automatic reply", "unsubscribe", true).category,
  "automatic",
);
console.log("Reply classification passed");
