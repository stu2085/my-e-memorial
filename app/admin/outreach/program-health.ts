export type Worker = {
  outcome: string;
  completed_at: string;
  outcome_since: string;
  last_success_at: string | null;
};
export type ProgramHealth = {
  as_of: string;
  production: boolean;
  smtp_enabled: boolean;
  smtp_configured: boolean;
  webhook_configured: boolean;
  enabled: boolean;
  auto_approve: boolean;
  direct_research_enabled: boolean;
  reserve: number | null;
  reserve_target: number;
  daily_limit: number;
  send_window: boolean;
  send_window_minutes: number;
  schedule_valid: boolean;
  sender_details_valid: boolean;
  followup_settings_valid: boolean;
  reply_checked_at: string | null;
  reply_check_failed_at: string | null;
  unresolved_count: number;
  unresolved_since: string | null;
  last_sent: string | null;
  last_assessment: string | null;
  candidates_waiting: number;
  jobs: { ready: number; waiting_capacity: number; needs_evidence: number; held: number; last_approved: string | null; last_job_update: string | null;
    errors?: number; retryable_errors?: number;
    last_error?: { candidate: string; result: string; attempts: number; at: string } | null;
  } | null;
  recovery: { active: boolean; last_run: { status: string; started_at: string; completed_at: string | null } | null; last_success_at: string | null } | null;
  domains: { pending: number; held: number; last_review: string | null;
    last_domain?: { domain: string; status: string; at: string } | null;
  } | null;
  messages: { used: number; accepted: number; delivered: number; followups_accepted: number; queued: number; bounced: number; failed: number };
  sender: Worker | null;
  backlinks: Worker | null;
  backlinks_due: number;
  last_backlink_check: string | null;
};
type Tone = "attention" | "waiting" | "ok" | "unknown";
export type HealthItem = {
  name: string;
  tone: Tone;
  status: string;
  reason: string;
  detail?: string;
  lastSuccess?: string | null;
  since?: string | null;
};

const minutes = (end: string, start?: string | null) =>
  start ? (Date.parse(end) - Date.parse(start)) / 60000 : Infinity;

// View-only evaluation of the actual dispatch gates and observed run results.
// "Idle" is never evidence that prospect discovery or qualification ran.
export function programHealthItems(h: ProgramHealth): HealthItem[] {
  const now = h.as_of;
  const m = h.messages;
  const repliesFailed = !!h.reply_check_failed_at &&
    (!h.reply_checked_at || Date.parse(h.reply_check_failed_at) >= Date.parse(h.reply_checked_at));
  const replyAge = minutes(now, h.reply_checked_at);
  const replyBlocked = repliesFailed || replyAge > 10 || replyAge < 0;
  let sender: HealthItem = {
    name: "New outreach emails", tone: "ok", status: "Ready",
    reason: "Sending is enabled and approved letters are available.",
    detail: `${m.accepted}/${h.daily_limit} initial emails accepted today · ${m.delivered} confirmed delivered · ${m.used} quota slots used.`,
    lastSuccess: h.last_sent,
  };
  const senderState = (tone: Tone, status: string, reason: string, since?: string | null) =>
    Object.assign(sender, { tone, status, reason, since });
  if (!h.production) senderState("unknown", "Preview", "Scheduled sending runs only in production.");
  else if (h.unresolved_count) senderState("attention", "Stopped — outcome unresolved", `${h.unresolved_count} submission(s) are sending or uncertain. Reconcile their outcomes before resuming; do not retry blindly.`, h.unresolved_since);
  else if (!h.enabled) senderState("attention", "Paused", h.sender?.outcome === "review_required" ? "The sender stopped after a dispatch error. Administrator review is required." : "Sending is disabled in outreach settings. Review the reason before enabling it.", h.sender?.outcome === "review_required" ? h.sender.outcome_since : null);
  else if (!h.smtp_enabled || !h.smtp_configured) senderState("attention", "Stopped — SMTP", "Production SMTP is disabled or incomplete.");
  else if (!h.schedule_valid || !h.sender_details_valid) senderState("attention", "Stopped — settings", "Weekday/time-zone settings or required sender details are invalid.");
  else if (h.sender && ["failed","uncertain","review_required"].includes(h.sender.outcome)) senderState("attention", "Last dispatch failed", "The last sender run reported a failure or an uncertain result. Review Activity and delivery records.", h.sender.outcome_since);
  else if (!h.send_window) senderState("waiting", "Waiting — schedule", "New messages and automatic follow-ups are scheduled on weekdays, 9 AM–5 PM Eastern.");
  else if (replyBlocked) senderState("attention", "Waiting — reply check", "Dispatch safety gate requires a successful reply check within the last 10 minutes.", repliesFailed ? h.reply_check_failed_at : null);
  else if (h.send_window_minutes >= 45 && minutes(now, h.sender?.completed_at) > 45) senderState("attention", "No recent sender heartbeat", "No sender completion has been recorded in the last 45 minutes during the sending window. Check the scheduler.");
  else if (m.used >= h.daily_limit) senderState("waiting", "Initial quota reached", "No more new letters are due today. Eligible follow-ups may still send.");
  else if (h.reserve === null) senderState("unknown", "Reserve unknown", "Unable to verify the approved, sendable reserve.");
  else if (!h.reserve) senderState("attention", "Stopped — no approved letters", "No verified, approved unsent letters are available. Qualification must replenish the reserve.");
  else if (h.sender?.outcome === "cancelled") senderState("attention", "Last reservation cancelled", "The last reservation did not pass the final dispatch check. Review queue and Activity.", h.sender.outcome_since);
  else if (!h.sender) senderState("unknown", "Awaiting sender heartbeat", "Letters are queued, but there is no recorded sender completion yet.");
  else if (h.sender.outcome === "idle") senderState("waiting", "Last run idle", "The last dispatch completed without claiming a message. Await the next scheduled attempt; final dispatch gates still apply.");
  sender.detail += h.sender?.completed_at ? ` Last sender run: ${h.sender.outcome.replaceAll("_", " ")}.` : " No sender completion recorded.";

  const q: HealthItem = {
    name: "Prospect qualification", tone: "unknown", status: "Status unavailable",
    reason: "Qualification job or reserve diagnostics are unavailable.",
    lastSuccess: h.jobs?.last_approved,
  };
  const backlog = h.domains ? h.domains.pending + h.domains.held : null;
  const jobs = h.jobs;
  q.detail = `Approved reserve: ${h.reserve ?? "unknown"}/${h.reserve_target}. ${backlog === null ? "Domain backlog unknown." : `${h.domains!.pending} unreviewed domains · ${h.domains!.held} deferred or under review.`} ${jobs ? `${jobs.ready} ready jobs · ${jobs.needs_evidence} need evidence · ${jobs.held} held jobs · ${jobs.waiting_capacity} waiting for capacity.` : ""}`;
  if (jobs?.errors !== undefined) q.detail += ` ${jobs.errors} qualification errors (${jobs.retryable_errors ?? 0} eligible for automatic retry).`;
  const qualificationState = (tone: Tone, status: string, reason: string) => Object.assign(q, {tone, status, reason});
  if (!h.auto_approve) qualificationState("attention", "Automatic approval paused", "Qualified letters may require manual approval before they can enter the sending queue.");
  else if (h.reserve !== null && h.reserve >= h.reserve_target) qualificationState("waiting", "Reserve target reached", "Replenishment can wait until the approved reserve falls below its target.");
  else if (jobs && h.reserve !== null) {
    if (jobs.ready + jobs.waiting_capacity > 0) {
      if (!h.recovery?.active || minutes(now, h.recovery.last_success_at) > 5 ||
        ["failed"].includes(h.recovery.last_run?.status || ""))
        qualificationState("attention", "Ready jobs not reliably processing", "Evidence is queued but the qualification recovery scheduler is inactive, failing, or has no recent successful run.");
      else qualificationState("ok", "Ready evidence queued", "Recovery is running; ready jobs can be processed. This does not establish that new prospects are being discovered.");
    } else if (jobs.errors) {
      if (jobs.retryable_errors === jobs.errors && h.recovery?.active && minutes(now, h.recovery.last_success_at) <= 5 && h.recovery.last_run?.status !== "failed")
        qualificationState("waiting", "Automatic retry scheduled", "Previously saved evidence encountered a temporary database conflict. The native recovery worker retries eligible jobs after their backoff delay.");
      else qualificationState("attention", "Qualification errors need review", "One or more saved-evidence jobs failed. Only recognized temporary transaction or lock conflicts can be automatically retried; other failures need review.");
    } else if ((backlog ?? 0) > 0 || jobs.needs_evidence > 0 || jobs.held > 0 || h.candidates_waiting > 0)
      qualificationState("attention", "Waiting — verified evidence", `No ready qualification jobs exist despite a reserve below target. ${h.direct_research_enabled ? "Direct research is enabled, but an active discovery worker has not been verified." : "Direct research is disabled; a separate authorized discovery source must supply evidence."} Permission holds must remain protected.`);
    else if (backlog === null) qualificationState("unknown", "Domain backlog unavailable", "No ready jobs are recorded, but the domain inventory could not be verified.");
    else qualificationState("waiting", "No remaining ready work", "No ready jobs or outstanding domain and candidate backlog are recorded.");
  }
  const recovery: HealthItem = {name:"Qualification recovery scheduler", tone:"unknown", status:"Not verified", reason:"No scheduler record is available.", lastSuccess:h.recovery?.last_success_at};
  if (h.recovery) {
    if (!h.recovery.active) Object.assign(recovery,{tone:"attention",status:"Stopped",reason:"The database recovery cron is inactive."});
    else if (h.recovery.last_run?.status === "failed") Object.assign(recovery,{tone:"attention",status:"Failed",reason:"The latest database recovery job failed.",since:h.recovery.last_run.started_at});
    else if (minutes(now,h.recovery.last_success_at)>5) Object.assign(recovery,{tone:"attention",status:"No recent successful run",reason:"No successful recovery execution has been recorded in the last five minutes."});
    else if (jobs?.errors) {
      const remaining = jobs.errors - (jobs.retryable_errors ?? 0);
      Object.assign(recovery, remaining > 0
        ? {tone:"attention",status:"Some jobs need review",reason:`${remaining} error(s) are not eligible for automatic retry. Other ready evidence can continue processing.`}
        : {tone:"waiting",status:"Retry scheduled",reason:"The recovery worker is running. Known temporary database conflicts are retried after 5, 10 or 15 minutes, at most three retries per saved job."});
    } else Object.assign(recovery,{tone:"ok",status:"Running on schedule",reason:"Recent successful execution recorded. This worker processes saved evidence; it does not discover or verify new contacts."});
  }
  if (jobs?.errors !== undefined) {
    recovery.detail = `${jobs.errors} unresolved native qualification errors · ${jobs.retryable_errors ?? 0} eligible for retry.`;
    if (jobs.last_error) {
      const failure = jobs.last_error;
      const codes: Record<string, string> = {
        error_40001: "Serialization conflict (40001)", error_40P01: "Database deadlock (40P01)", error_55P03: "Lock unavailable (55P03)",
      };
      recovery.detail += ` Latest unresolved failure: ${failure.candidate} — ${codes[failure.result] || failure.result} · ${failure.attempts} attempt(s).`;
      recovery.since ??= failure.at;
    }
  }
  const replies: HealthItem = {name:"Incoming replies", tone:replyBlocked?"attention":"ok", status:repliesFailed?"Last check failed":replyAge>10||replyAge<0?"Check overdue":"Up to date", reason:replyBlocked?"Sending waits for a fresh successful reply check. Check email integration and scheduler if this persists.":"A successful reply check was recorded within the last 10 minutes.", lastSuccess:h.reply_checked_at, since:repliesFailed?h.reply_check_failed_at:null};
  const followups: HealthItem = {
    name:"Automatic follow-ups", tone: sender.tone, status: sender.status,
    reason: sender.reason,
    detail: `${m.followups_accepted} follow-ups accepted today. Only eligible delivered initial emails with no response or suppression may be followed up after seven days.`,
    lastSuccess: h.last_sent,
    since: sender.since,
  };
  // A new-letter quota or an empty initial reserve is not a follow-up stop.
  if (!h.followup_settings_valid) Object.assign(followups,{tone:"attention",status:"Stopped — settings",reason:"Automatic follow-up requires the approved seven-day, one-follow-up settings."});
  else if (["Initial quota reached","Stopped — no approved letters","Reserve unknown"].includes(sender.status)) Object.assign(followups,{tone:"waiting",status:"Awaiting eligible follow-ups",reason:"New-letter reserve and quota do not prevent eligible follow-ups. The same sender and safety gates apply."});
  else if (sender.status==="Ready") Object.assign(followups,{tone:"waiting",status:"Awaiting eligible follow-ups",reason:"Sending is enabled. Follow-ups are selected only when eligible and due."});
  const delivery: HealthItem = {name:"Delivery confirmation",tone:"ok",status:"No recorded issue today",reason:`${m.bounced} bounced · ${m.failed} failed · ${m.queued} awaiting confirmation today. Acceptance is not confirmed delivery.`};
  if (!h.production) Object.assign(delivery,{tone:"unknown",status:"Preview",reason:"Delivery monitoring is a production service."});
  else if (!h.webhook_configured) Object.assign(delivery,{tone:"attention",status:"Monitoring not configured"});
  else if (m.bounced || m.failed) Object.assign(delivery,{tone:"attention",status:"Delivery issues recorded"});
  else if (m.queued) Object.assign(delivery,{tone:"waiting",status:"Awaiting confirmation"});
  const backlinks: HealthItem = {name:"Backlink monitoring",tone:"unknown",status:"Awaiting heartbeat",reason:`${h.backlinks_due} permitted links due for a check.`,lastSuccess:h.last_backlink_check};
  if (h.backlinks?.outcome==="check_failed") Object.assign(backlinks,{tone:"attention",status:"Last check failed",since:h.backlinks.outcome_since});
  else if (h.backlinks && minutes(now,h.backlinks.completed_at)>35) Object.assign(backlinks,{tone:"attention",status:"No recent heartbeat"});
  else if (h.backlinks) Object.assign(backlinks,{tone:h.backlinks_due?"ok":"waiting",status:h.backlinks_due?"Checks due":"No permitted checks due"});
  return [q,recovery,sender,followups,replies,delivery,backlinks];
}
