// Pure status logic; no production calls, email or network.
const assert = require("node:assert/strict"), fs = require("node:fs"), ts = require("typescript");
const model = {};
new Function("exports",ts.transpileModule(fs.readFileSync("app/admin/outreach/program-health.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(model);
const time="2026-12-30T17:00:00Z", recent="2026-12-30T16:57:00Z", old="2026-12-30T15:00:00Z";
const worker={outcome:"accepted",completed_at:recent,outcome_since:recent,last_success_at:recent};
const base={
 as_of:time,production:true,smtp_enabled:true,smtp_configured:true,webhook_configured:true,
 enabled:true,auto_approve:true,direct_research_enabled:false,reserve:2,reserve_target:50,daily_limit:10,
 send_window:true,send_window_minutes:120,schedule_valid:true,sender_details_valid:true,followup_settings_valid:true,
 reply_checked_at:recent,reply_check_failed_at:null,unresolved_count:0,unresolved_since:null,last_sent:recent,last_assessment:recent,candidates_waiting:20,
 jobs:{ready:0,waiting_capacity:0,needs_evidence:27,held:17,last_approved:recent,last_job_update:recent},
 recovery:{active:true,last_run:{status:"succeeded",started_at:recent,completed_at:recent},last_success_at:recent},
 domains:{pending:301,held:310,last_review:recent},
 messages:{used:8,accepted:8,delivered:7,followups_accepted:9,queued:1,bounced:1,failed:0},
 sender:worker,backlinks:{...worker,outcome:"no_due"},backlinks_due:0,last_backlink_check:recent
};
const find=(overrides,name)=>model.programHealthItems({...base,...overrides}).find(x=>x.name===name);
const q="Prospect qualification", r="Qualification recovery scheduler", s="New outreach emails", f="Automatic follow-ups";
assert.equal(find({},q).status,"Waiting — verified evidence");
assert.equal(find({},r).tone,"ok"); // functioning recovery is not functioning discovery
assert.equal(find({reserve:50},q).status,"Reserve target reached");
assert.equal(find({reserve:null},q).tone,"unknown");
assert.equal(find({jobs:{...base.jobs,ready:3}},q).status,"Ready evidence queued");
assert.equal(find({jobs:{...base.jobs,ready:3},recovery:{...base.recovery,last_success_at:old}},q).tone,"attention");
assert.equal(find({recovery:{...base.recovery,active:false}},r).status,"Stopped");
assert.equal(find({send_window:false,reserve:0},s).status,"Waiting — schedule");
assert.equal(find({reserve:0},s).status,"Stopped — no approved letters");
assert.notEqual(find({reserve:0},f).tone,"attention");
assert.equal(find({messages:{...base.messages,used:10}},s).status,"Initial quota reached");
assert.notEqual(find({messages:{...base.messages,used:10}},f).tone,"attention");
assert.equal(find({unresolved_count:1,unresolved_since:old},s).since,old);
assert.equal(find({reply_checked_at:old},s).status,"Waiting — reply check");
assert.equal(find({reply_check_failed_at:time},s).status,"Waiting — reply check");
assert.equal(find({sender:null},s).status,"No recent sender heartbeat");
assert.equal(find({sender:null,send_window_minutes:4},s).status,"Awaiting sender heartbeat");
assert.equal(find({sender:{...worker,outcome:"uncertain"}},s).tone,"attention");
assert.equal(find({enabled:false,sender:{...worker,outcome:"review_required"}},s).reason.includes("Administrator review"),true);
assert.equal(find({production:false},s).status,"Preview");
assert.equal(find({smtp_enabled:false},s).status,"Stopped — SMTP");
assert.equal(find({followup_settings_valid:false},f).tone,"attention");
assert.equal(find({},"Delivery confirmation").status,"Delivery issues recorded");
assert.equal(find({backlinks:{...worker,completed_at:old}},"Backlink monitoring").tone,"attention");
console.log("Outreach health status checks passed");

const retryJobs = {...base.jobs, errors:2, retryable_errors:2, last_error:{candidate:"Example",result:"error_40P01",attempts:1,at:recent}};
assert.equal(find({jobs:retryJobs},q).status,"Automatic retry scheduled");
assert.equal(find({jobs:retryJobs},r).status,"Retry scheduled");
assert.ok(find({jobs:retryJobs},r).detail.includes("Database deadlock (40P01)"));
assert.ok(find({jobs:retryJobs},r).detail.includes("Example"));
const manualJobs = {...retryJobs,retryable_errors:1};
assert.equal(find({jobs:manualJobs},q).status,"Qualification errors need review");
assert.equal(find({jobs:manualJobs},r).tone,"attention");
assert.equal(find({jobs:{...manualJobs,ready:1}},q).status,"Ready evidence queued");
assert.equal(find({jobs:{...manualJobs,ready:1}},r).tone,"attention");
assert.equal(find({jobs:retryJobs,recovery:{...base.recovery,active:false}},q).tone,"attention");
assert.equal(find({jobs:retryJobs,recovery:{...base.recovery,last_run:{status:"failed",started_at:recent,completed_at:recent}}},r).status,"Failed");
assert.equal(find({jobs:manualJobs,reserve:50},q).status,"Reserve target reached");
assert.equal(find({jobs:manualJobs,reserve:50},r).tone,"attention");
console.log("Qualification retry and error diagnostics checks passed");
