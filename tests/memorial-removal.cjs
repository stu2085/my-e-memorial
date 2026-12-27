const assert = require("node:assert/strict");
const test = require("node:test");
const { publicMemorialSlug, removalResponse } = require("../lib/memorial-removal.ts");
const env = { NEXT_PUBLIC_SUPABASE_URL: "https://test.invalid", SUPABASE_SERVICE_ROLE_KEY: "fake-test-key" };
const mock = rows => async (url, options) => {
  assert.equal(url.searchParams.get("select"), "id");
  assert.equal(url.searchParams.get("moderation_removed_at"), "not.is.null");
  assert.equal(url.searchParams.get("slug"), "eq.test-slug");
  assert.equal(options.cache, "no-store");
  assert.equal(options.redirect, "error");
  return Response.json(rows);
};
test("removed memorial returns a neutral HTTP 410 for GET and HEAD", async () => {
  for (const path of ["/memorial/test-slug", "/memorial/test-slug/share-image", "/memorial/test%2Dslug/"]) {
    const res = await removalResponse(path, "GET", env, mock([{id:1}]));
    assert.equal(res.status, 410);
    assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.match(res.headers.get("cache-control"), /no-store/);
    const body = await res.text();
    assert.match(body, /Memorial Not Available/);
    assert.doesNotMatch(body, /test-slug|fake-test-key/);
    const head = await removalResponse(path, "HEAD", env, mock([{id:1}]));
    assert.equal(head.status, 410);
    assert.equal(await head.text(), "");
  }
});
test("normal, unknown and reinstated memorials continue through existing routes", async () => {
  assert.equal(await removalResponse("/memorial/test-slug", "GET", env, mock([])), null);
});
test("admin and other routes are not intercepted", async () => {
  for (const path of ["/memorial/test-slug/edit", "/search", "/admin/memorials", "/memorial/%2F", "/memorial/%XX"]) {
    assert.equal(publicMemorialSlug(path), null);
    assert.equal(await removalResponse(path, "GET", env, () => { throw Error("unexpected lookup"); }), null);
  }
});
test("lookup errors return retryable 503, not 410", async () => {
  for (const request of [async () => new Response(null,{status:500}), async () => {throw Error("offline")}, async () => Response.json({error:"invalid"})]) {
    const res = await removalResponse("/memorial/test-slug", "GET", env, request);
    assert.equal(res.status, 503);
    assert.equal(res.headers.get("retry-after"), "60");
  }
  assert.equal((await removalResponse("/memorial/test-slug","GET",{}, mock([]))).status, 503);
});
