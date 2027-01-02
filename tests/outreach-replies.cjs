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

const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";
const c = "33333333-3333-4333-8333-333333333333";
const id = x => "<" + x + "@outreach.myememorial.com>";
const date = Date.parse("2027-01-02T10:00:00Z");
const sent = new Map([
 [a,{organization_id:"org1",sent_at:"2027-01-01T10:00:00Z"}],
 [b,{organization_id:"org1",sent_at:"2027-01-01T11:00:00Z"}],
 [c,{organization_id:"org2",sent_at:"2027-01-01T10:00:00Z"}],
]);
const match = headers=>classifier.referencedOutreach(headers,sent,date);
assert.equal(match([{name:"In-Reply-To",value:id(a)}]),a);
assert.equal(match([{name:"References",value:id(a)+" "+id(b)}]),b);
assert.equal(match([{name:"In-Reply-To",value:id(a)},{name:"References",value:id(c)}]),null);
assert.equal(match([{name:"In-Reply-To",value:id(a)+" "+id(b)}]),null);
assert.equal(match([{name:"Subject",value:id(a)}]),null);
assert.equal(match([{name:"In-Reply-To",value:"<"+a+"@unrelated.example>"}]),null);
assert.equal(match([{name:"In-Reply-To",value:id("44444444-4444-4444-8444-444444444444")}]),null);
assert.equal(classifier.referencedOutreach([{name:"In-Reply-To",value:id(a)}],sent,Date.parse("2026-12-31T00:00:00Z")),null);
assert.equal(classifier.normalizeReplySubject("Re: Fwd: Following Up — MyEMemorial"),"following up — myememorial");
assert.equal(classifier.classifyReply("Re: Following Up — MyEMemorial","UNSUBSCRIBE",false).category,"unsubscribe");
console.log("PASS: exact original outreach ID, alternate reply, references, ambiguity, forged domain, unknown ID, and date guards.");
