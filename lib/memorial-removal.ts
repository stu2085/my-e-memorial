// Server-only helper: credentials are supplied only by the Next.js proxy.
const unavailableHtml = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Memorial Not Available | MyEMemorial</title><meta name="description" content="This memorial is no longer available."></head><body><main><h1>Memorial Not Available</h1><p>This memorial is no longer available.</p><p><a href="/search">Search Public MyEMemorials</a> · <a href="/">Return Home</a></p></main></body></html>';

export function publicMemorialSlug(pathname: string): string | null {
  const match = /^\/memorial\/([^/]+)(?:\/share-image)?\/?$/.exec(pathname);
  if (!match) return null;
  try {
    const slug = decodeURIComponent(match[1]);
    return slug && !/[\/\\\x00-\x1f\x7f]/.test(slug) ? slug : null;
  } catch {
    return null;
  }
}

function unavailable(status: 410 | 503, method: string): Response {
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-store",
    ...(status === 503 ? { "Retry-After": "60" } : { "X-Robots-Tag": "noindex, nofollow" }),
  };
  return new Response(
    method === "HEAD" ? null : status === 410 ? unavailableHtml : "Memorial temporarily unavailable.",
    { status, headers },
  );
}

export async function removalResponse(
  pathname: string,
  method: string,
  env: { NEXT_PUBLIC_SUPABASE_URL?: string; SUPABASE_SERVICE_ROLE_KEY?: string },
  request: typeof fetch = fetch,
): Promise<Response | null> {
  const slug = publicMemorialSlug(pathname);
  if (!slug || !["GET", "HEAD"].includes(method)) return null;
  const databaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!databaseUrl || !key) return unavailable(503, method);
  try {
    const url = new URL("/rest/v1/memorials", databaseUrl);
    url.searchParams.set("select", "id");
    url.searchParams.set("slug", "eq." + slug);
    url.searchParams.set("moderation_removed_at", "not.is.null");
    url.searchParams.set("limit", "1");
    const result = await request(url, {
      headers: { apikey: key, Authorization: "Bearer " + key },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!result.ok) return unavailable(503, method);
    const rows: unknown = await result.json();
    if (!Array.isArray(rows)) return unavailable(503, method);
    return rows.length ? unavailable(410, method) : null;
  } catch {
    // An unavailable database must never be mistaken for a permanent removal.
    return unavailable(503, method);
  }
}
