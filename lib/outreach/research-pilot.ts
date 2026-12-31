// Diagnostic only: no contact addresses, prospect writes, approvals, or sending.
const PROVIDER = "https://overpass.private.coffee/api/interpreter";
const QUERY = '[out:json][timeout:8];nwr["shop"="funeral_directors"](40.00,-76.36,40.10,-76.25);out count;';
const MAX_BYTES = 65536;

type Snapshot = { reserve: number; target: number; autoApprove: boolean };
type Stage = "database" | "provider";
type Failure = "database_unavailable" | "provider_http_error" | "provider_timeout" | "provider_network_error" | "provider_invalid_response";
type Event = { runId: string; stage: Stage; state: "started" | "completed" | "failed"; elapsedMs?: number; failure?: Failure; httpStatus?: number };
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
  emit({ stage: "provider", state: "started" });
  const failed = (failure: Failure, httpStatus?: number) => {
    emit({ stage: "provider", state: "failed", failure, httpStatus, elapsedMs: Date.now() - providerStart });
    return { runId, status: failure, ...snapshot, httpStatus, elapsedMs: Date.now() - start };
  };
  const signal = AbortSignal.timeout(12000);
  let response: Response;
  try {
    response = await fetcher(PROVIDER, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "MyEMemorialResearchPilot/1.0 (+https://www.myememorial.com)" }, body: new URLSearchParams({ data: QUERY }), signal, redirect: "error", cache: "no-store" });
  } catch (error) {
    return failed(signal.aborted || (error instanceof Error && error.name === "TimeoutError") ? "provider_timeout" : "provider_network_error");
  }
  if (!response.ok) { await response.body?.cancel().catch(() => {}); return failed("provider_http_error", response.status); }
  let count: number;
  try {
    const result = JSON.parse(await boundedText(response));
    if (result.remark || !Array.isArray(result.elements) || result.elements.length !== 1 || result.elements[0].type !== "count") throw new Error("invalid count");
    const total = result.elements[0].tags?.total;
    if (typeof total !== "string" || !/^\d+$/.test(total)) throw new Error("invalid count");
    count = Number(total);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("invalid count");
  } catch (error) { return failed(signal.aborted || (error instanceof Error && error.name === "TimeoutError") ? "provider_timeout" : "provider_invalid_response", response.status); }
  emit({ stage: "provider", state: "completed", httpStatus: response.status, elapsedMs: Date.now() - providerStart });
  return { runId, status: "ok" as const, ...snapshot, organizationCount: count, httpStatus: response.status, elapsedMs: Date.now() - start };
}
