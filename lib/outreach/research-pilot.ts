// Read-only diagnostic of the existing competitor queue. No provider calls, prospect writes, approvals, or sending.
type Snapshot = { reserve: number; target: number; autoApprove: boolean };
type QueueRow = { domain: string; status: string; everloved_backlinks: number; forevermissed_backlinks: number };
type QueueSnapshot = { rows: unknown[]; count: number };
type Stage = "database" | "queue" | "prospect";
type Event = { runId: string; stage: Stage; state: "started" | "completed" | "failed" | "skipped"; elapsedMs?: number; failure?: "database_unavailable" | "queue_unavailable" | "invalid_queue_record"; domain?: string; outcome?: "selected_for_research" | "invalid_queue_record"; queueCount?: number; selected?: number; skipped?: number };
type Input = { readDatabase: () => Promise<Snapshot>; readQueue: () => Promise<QueueSnapshot>; log: (event: Event) => void };
const SAMPLE_SIZE = 5;
const MAX_QUEUE = 20000;
const PAGE_SIZE = 500;
// Do not silently stop at the Data API's single-page row limit.
export async function readCompleteSnapshot<T extends {domain:string}>(read:(from:number,to:number)=>PromiseLike<{data:T[]|null;count:number|null;error:unknown}>):Promise<T[]> {
  const rows:T[]=[]; const seen=new Set<string>(); let expected:number|null=null;
  for(let offset=0;offset<MAX_QUEUE;offset+=PAGE_SIZE){
    const p=await read(offset,offset+PAGE_SIZE-1);
    if(p.error||!Array.isArray(p.data)||typeof p.count!=="number"||!Number.isSafeInteger(p.count)||p.count<0||p.count>MAX_QUEUE)throw Error("source snapshot unavailable");
    if(expected===null)expected=p.count;else if(expected!==p.count)throw Error("source snapshot changed");
    for(const row of p.data){if(seen.has(row.domain))throw Error("duplicate snapshot row");seen.add(row.domain);rows.push(row);}
    if(rows.length===expected)return rows;
    if(p.data.length!==PAGE_SIZE||rows.length>expected)throw Error("incomplete source snapshot");
  }
  throw Error("source snapshot exceeds bound");
}
const count = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const valid = (row: unknown): row is QueueRow => {
  if (!row || typeof row !== "object") return false;
  const r = row as Partial<QueueRow>;
  return typeof r.domain === "string" && r.domain.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(r.domain) &&
    (r.status === "pending" || r.status === "deferred" || r.status === "needs_review") && count(r.everloved_backlinks) && count(r.forevermissed_backlinks);
};
const priority = (d: string) => /hospice|bereav|grief|genealog|history|historic|heritage|ancestr|familytree|archives|library|museum|roots|palliative/i.test(d) ? 1 :
  /funeral|cemet|mortuar|cremat|memorial|senior|aging|assistedliving|nursinghome|family|community|society|support|care/i.test(d) ? 2 : /\.(org|edu|gov)$/i.test(d) ? 3 : 4;
const both = (r: QueueRow) => Number(r.everloved_backlinks > 0 && r.forevermissed_backlinks > 0);
const total = (r: QueueRow) => r.everloved_backlinks + r.forevermissed_backlinks;
export async function runResearchPilot({ readDatabase, readQueue, log }: Input) {
  const runId = crypto.randomUUID();
  const emit = (event: Omit<Event, "runId">) => log({ runId, ...event });
  const start = Date.now();
  const mode = "queue_read_only" as const;
  const qualificationPerformed = false;
  emit({ stage: "database", state: "started" });
  let snapshot: Snapshot;
  try {
    snapshot = await readDatabase();
    if (!count(snapshot.reserve) || !count(snapshot.target) || typeof snapshot.autoApprove !== "boolean") throw new Error("invalid snapshot");
  } catch {
    emit({ stage: "database", state: "failed", failure: "database_unavailable", elapsedMs: Date.now() - start });
    return { runId, status: "database_unavailable" as const, mode, qualificationPerformed, elapsedMs: Date.now() - start };
  }
  emit({ stage: "database", state: "completed", elapsedMs: Date.now() - start });
  const queueStart = Date.now();
  emit({ stage: "queue", state: "started" });
  let queue: QueueSnapshot;
  try {
    queue = await readQueue();
    if (!count(queue.count) || !Array.isArray(queue.rows) || queue.count > MAX_QUEUE || queue.rows.length !== queue.count) throw new Error("invalid or incomplete queue snapshot");
  } catch {
    emit({ stage: "queue", state: "failed", failure: "queue_unavailable", elapsedMs: Date.now() - queueStart });
    return { runId, status: "queue_unavailable" as const, mode, qualificationPerformed, ...snapshot, elapsedMs: Date.now() - start };
  }
  const eligible: QueueRow[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const row of queue.rows) {
    if (!valid(row) || seen.has(row.domain)) {
      skipped++;
      emit({ stage: "prospect", state: "skipped", outcome: "invalid_queue_record" });
      continue;
    }
    seen.add(row.domain);
    eligible.push(row);
  }
  eligible.sort((a,b) => priority(a.domain)-priority(b.domain) || both(b)-both(a) || total(b)-total(a) || a.domain.localeCompare(b.domain,"en"));
  const batch = eligible.slice(0,SAMPLE_SIZE);
  for (const row of batch) emit({ stage: "prospect", state: "completed", domain: row.domain, outcome: "selected_for_research" });
  emit({ stage: "queue", state: "completed", queueCount: queue.count, selected: batch.length, skipped, elapsedMs: Date.now() - queueStart });
  return { runId, status: "ok" as const, mode, qualificationPerformed, ...snapshot, queueCount: queue.count, selected: batch.length, skipped, newApprovals: 0, emailsSent: 0, elapsedMs: Date.now() - start };
}
