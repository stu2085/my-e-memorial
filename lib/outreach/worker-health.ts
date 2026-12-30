import type { SupabaseClient } from "@supabase/supabase-js";

// Reporting must never block, retry or otherwise change the outreach decision.
export async function recordWorkerHealth(
  db: SupabaseClient,
  worker: "sender" | "backlinks",
  result: string,
  started: string,
) {
  try {
    const { error } = await db.rpc("outreach_record_worker_health", { worker, result, started }).abortSignal(AbortSignal.timeout(1500));
    if (error) console.warn("Outreach health recording unavailable");
  } catch {
    console.warn("Outreach health recording unavailable");
  }
}
