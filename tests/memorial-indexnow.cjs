const { test } = require("node:test");
const assert = require("node:assert/strict");
const {indexNowKeyResponse, submitRemovedMemorials} = require("../lib/memorial-indexnow.ts");
const key = "a".repeat(64);
const rows = [{id:1,slug:"removed",removed_at:"2026-12-01T00:00:00Z"},{id:2,slug:"restored",removed_at:"2026-12-01T00:00:00Z"}];
test("only the exact configured key file responds",async()=>{
  assert.equal(await indexNowKeyResponse("/memorial/"+key+".txt","GET",key).text(),key);
  assert.equal(await indexNowKeyResponse("/memorial/"+key+".txt","HEAD",key).text(),"");
  assert.equal(indexNowKeyResponse("/memorial/incorrect.txt","GET",key),null);
  assert.equal(indexNowKeyResponse("/memorial/"+key+".txt","GET",undefined),null);
});
test("only confirmed live 410 URLs are submitted and accepted recorded",async()=>{
  let attempts, posts=0;
  const out=await submitRemovedMemorials(key,rows,async x=>{attempts=x},async(url,opts)=>{
    if (url.endsWith(".txt")) return new Response(key);
    if (url.endsWith("/removed")) return new Response(null,{status:410});
    if (url.endsWith("/restored")) return new Response(null,{status:200});
    assert.equal(opts.method,"POST"); posts++;
    const body=JSON.parse(opts.body);
    assert.deepEqual(body.urlList,["https://www.myememorial.com/memorial/removed"]);
    assert.equal(body.keyLocation,"https://www.myememorial.com/memorial/"+key+".txt");
    return new Response(null,{status:202});
  });
  assert.deepEqual(out,{checked:2,accepted:1,retry:1}); assert.equal(posts,1);
  assert.ok(attempts[0].accepted_at); assert.equal(attempts[0].response_status,202);
  assert.equal(attempts[1].accepted_at,null);
});
test("failed submissions remain unaccepted for retry",async()=>{
  let attempts;
  const result=await submitRemovedMemorials(key,[rows[0]],async x=>{attempts=x},async(url)=>{
    if(url.endsWith(".txt"))return new Response(key);
    if(url.endsWith("/removed"))return new Response(null,{status:410});
    return new Response(null,{status:429});
  });
  assert.equal(result.retry,1);assert.equal(attempts[0].accepted_at,null);
  assert.equal(attempts[0].response_status,429);
});
test("key validation failure prevents checking or submitting URLs",async()=>{
  let calls=0;
  await assert.rejects(()=>submitRemovedMemorials(key,rows,async()=>{throw Error("unexpected record")},async()=>{calls++; return new Response("wrong")}));
  assert.equal(calls,1);
});
