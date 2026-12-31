// Diagnostic only: no contact addresses, prospect writes, approvals, or sending.
const PROVIDER = "https://overpass.private.coffee/api/interpreter";
const QUERY = '[out:json][timeout:8];nwr["shop"="funeral_directors"](40.00,-76.36,40.10,-76.25);out count;';
const MAX_BYTES = 65536;
const PROVIDER_BUDGET_MS = 16000;
const RETRY_DELAY_MS = 2000;
const REQUEST_LIMIT_MS = 12000;

type Snapshot = { reserve: number; target: number; autoApprove: boolean };
type Stage = "database" | "provider";
type Failure = "database_unavailable" | "provider_http_error" | "provider_timeout" | "provider_network_error" | "provider_invalid_response";
type RetrySkippedReason = "status_not_retryable" | "attempt_limit" | "retry_after_header" | "insufficient_budget" | "budget_expired_after_delay";
type Event = { runId: string; stage: Stage; state: "started" | "completed" | "failed" | "retry_scheduled"; elapsedMs?: number; failure?: Failure; httpStatus?: number; attempt?: number; retryDelayMs?: number; retrySkippedReason?: RetrySkippedReason; retryAfterSeconds?: number };
type Input = { readDatabase: () => Promise<Snapshot>; fetcher?: typeof fetch; log: (event: Event) => void };

async function boundedText(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("missing body");
  const decoder = new TextDecoder();
  let bytes = 0, text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) throw new Error("oversized body");
      text += decoder.decode(value, { stream: true });
    }
  } finally { await reader.cancel().catch(() => {}); }
}

export async function runResearchPilot({ readDatabase, fetcher = fetch, log }: Input) {
  const runId = crypto.randomUUID();
  const emit = (event: Omit<Event, "runId">) => log({ runId, ...event });
  const start = Date.now();
  emit({ stage: "database", state: "started" });
  let snapshot: Snapshot;
  try {
    snapshot = await readDatabase();
    if (!Number.isSafeInteger(snapshot.reserve) || snapshot.reserve < 0 || !Number.isSafeInteger(snapshot.target) || snapshot.target < 0 || typeof snapshot.autoApprove !== "boolean") throw new Error("invalid snapshot");
  } catch {
    emit({ stage: "database", state: "failed", failure: "database_unavailable", elapsedMs: Date.now() - start });
    return { runId, status: "database_unavailable" as const, elapsedMs: Date.now() - start };
  }
  emit({ stage: "database", state: "completed", elapsedMs: Date.now() - start });
  const providerStart = Date.now();
  const deadline = providerStart + PROVIDER_BUDGET_MS;
  let attempt = 1;
  const failed = (failure: Failure, httpStatus?: number, retrySkippedReason?: RetrySkippedReason, retryAfterSeconds?: number) => {
    emit({ stage: "provider", state: "failed", attempt, failure, httpStatus, elapsedMs: Date.now() - providerStart, retrySkippedReason, retryAfterSeconds });
    return { runId, status: failure, ...snapshot, httpStatus, attempts: attempt, elapsedMs: Date.now() - start };
  };
  let response: Response;
  let signal: AbortSignal;
  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return failed("provider_timeout");
    signal = AbortSignal.timeout(Math.min(REQUEST_LIMIT_MS, remaining));
    emit({ stage: "provider", state: "started", attempt });
    try {
      response = await fetcher(PROVIDER, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "MyEMemorialResearchPilot/1.0 (+https://www.myememorial.com)" }, body: new URLSearchParams({ data: QUERY }), signal, redirect: "error", cache: "no-store" });
    } catch (error) {
      return failed(signal.aborted || (error instanceof Error && error.name === "TimeoutError") ? "provider_timeout" : "provider_network_error");
    }
    if (response.ok) break;
    await response.body?.cancel().catch(() => {});
    // Only retry the observed transient gateway failure, once, sequentially.
    // Never retry an explicit Retry-After instruction or exceed the shared budget.
    const retryAfter = response.headers.get("Retry-After");
    if (response.status !== 504) return failed("provider_http_error", response.status, "status_not_retryable");
    if (attempt !== 1) return failed("provider_http_error", response.status, "attempt_limit");
    if (retryAfter !== null) {
      // Never log raw response headers; only a validated, nonnegative numeric delay.
      const seconds = /^\d+$/.test(retryAfter) ? Number(retryAfter) : NaN;
      return failed("provider_http_error", response.status, "retry_after_header", Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : undefined);
    }
    if (deadline - Date.now() <= RETRY_DELAY_MS + 1000) return failed("provider_http_error", response.status, "insufficient_budget");
    emit({ stage: "provider", state: "retry_scheduled", attempt, failure: "provider_http_error", httpStatus: 504, retryDelayMs: RETRY_DELAY_MS, elapsedMs: Date.now() - providerStart });
    await new Promise<void>(resolve => setTimeout(resolve, RETRY_DELAY_MS));
    if (deadline - Date.now() <= 1000) return failed("provider_http_error", 504, "budget_expired_after_delay");
    attempt++;
  }
  let count: number;
  try {
    const result = JSON.parse(await boundedText(response));
    if (result.remark || !Array.isArray(result.elements) || result.elements.length !== 1 || result.elements[0].type !== "count") throw new Error("invalid count");
    const total = result.elements[0].tags?.total;
    if (typeof total !== "string" || !/^\d+$/.test(total)) throw new Error("invalid count");
    count = Number(total);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("invalid count");
  } catch (error) { return failed(signal.aborted || (error instanceof Error && error.name === "TimeoutError") ? "provider_timeout" : "provider_invalid_response", response.status); }
  emit({ stage: "provider", state: "completed", attempt, httpStatus: response.status, elapsedMs: Date.now() - providerStart });
  return { runId, status: "ok" as const, ...snapshot, organizationCount: count, httpStatus: response.status, attempts: attempt, elapsedMs: Date.now() - start };
}
