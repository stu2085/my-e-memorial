// IndexNow credentials must stay in production environment variables, not source.
export const INDEXNOW_ORIGIN = "https://www.myememorial.com";
const ENDPOINT = "https://api.indexnow.org/indexnow";
export function validIndexNowKey(key: string | undefined): key is string {
  return typeof key === "string" && /^[a-f0-9]{32,128}$/i.test(key);
}
export function indexNowKeyResponse(pathname: string, method: string, key?: string): Response | null {
  if (!validIndexNowKey(key) || !["GET", "HEAD"].includes(method) ||
      pathname !== "/memorial/" + key + ".txt") return null;
  return new Response(method === "HEAD" ? null : key, {
    status: 200, headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

type Removed = { id: number; slug: string; removed_at: string };
type Attempt = { memorial_id: number; removed_at: string; last_attempted_at: string; accepted_at: string | null; response_status: number | null };
export async function submitRemovedMemorials(
  key: string,
  rows: Removed[],
  record: (attempts: Attempt[]) => Promise<void>,
  request: typeof fetch = fetch,
): Promise<{ checked: number; accepted: number; retry: number }> {
  if (!validIndexNowKey(key)) throw new Error("Invalid IndexNow key");
  if (!rows.length) return {checked: 0, accepted: 0, retry: 0};
  const keyLocation = INDEXNOW_ORIGIN + "/memorial/" + key + ".txt";
  const verified = await request(keyLocation, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (verified.status !== 200 || (await verified.text()).trim() !== key) throw new Error("Key unavailable");
  const inspected = await Promise.all(rows.map(async row => {
    let status: number | null = null;
    let url: string | null = null;
    // Do not let malformed slugs form a different path or URL.
    if (row.slug && !/[\/\\\x00-\x1f\x7f]/.test(row.slug) && row.slug !== "." && row.slug !== "..") {
      url = INDEXNOW_ORIGIN + "/memorial/" + encodeURIComponent(row.slug);
      try {
        const response = await request(url, {method:"HEAD", redirect:"error", cache:"no-store", signal:AbortSignal.timeout(8000)});
        status = response.status;
      } catch { /* retry next run */ }
    }
    return {row,url,status};
  }));
  const eligible = inspected.filter(item => item.status === 410 && item.url);
  let result: number | null = null;
  if (eligible.length) {
    try {
      const response = await request(ENDPOINT, {
        method:"POST", redirect:"error", signal:AbortSignal.timeout(12000),
        headers:{"Content-Type":"application/json; charset=utf-8"},
        body: JSON.stringify({host:"www.myememorial.com", key, keyLocation, urlList:eligible.map(item=>item.url)}),
      });
      result = response.status;
    } catch { /* retry next run */ }
  }
  const now = new Date().toISOString();
  const accepted = result === 200 || result === 202;
  await record(inspected.map(({row, status}) => ({
    memorial_id:row.id, removed_at:row.removed_at, last_attempted_at:now,
    accepted_at:status === 410 && accepted ? now : null,
    response_status:status === 410 ? result : status,
  })));
  const count = accepted ? eligible.length : 0;
  return {checked:rows.length, accepted:count, retry:rows.length-count};
}
