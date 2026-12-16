// No live credentials or external requests. Exercise the production checkout handler.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const Module = require("node:module");
require.extensions[".ts"] = (m,f) => m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
}).outputText,f);
process.env.STRIPE_SECRET_KEY="fake-for-local-checks";
process.env.NEXT_PUBLIC_SITE_URL="https://example.invalid";
const calls=[];
const original=Module._load;
Module._load=function(name,parent,...rest) {
  if(name==="stripe") return class Stripe {
    checkout={sessions:{create:async params=>{
      calls.push(params);
      return {url:"https://example.invalid/session",metadata:params.metadata};
    }}};
  };
  if(name==="@supabase/supabase-js") return {createClient:()=>({
    auth:{getUser:async()=>({data:{user:{id:"owner"}}})},
    from:()=>({select(){return this},eq(){return this},single:async()=>({data:{id:7,owner_id:"owner",plan:"basic",is_living_preplan:false}})})
  })};
  if(name.endsWith("/ga4-server-config")) return {checkoutGa4Metadata:()=>({})};
  if(name.endsWith("/privacy-preferences")) return {requestTrackingPreferences:()=>({analytics:false})};
  if(name.endsWith("/ga4-purchase")) return {parseGa4Context:()=>null};
  if(name.endsWith("/ga4-checkout")) return {};
  return original.call(this,name,parent,...rest);
};
const {POST}=require("../app/api/checkout/route.ts");
const {confirmPurchase}=require("../lib/confirm-purchase.ts");
Module._load=original;
async function send(body) {
  return POST(new Request("https://example.invalid/api/checkout",{
    method:"POST",headers:{authorization:"Bearer fake"},body:JSON.stringify(body),
  }));
}
(async()=>{
  for(const [body,price,label] of [
    [{plan:"basic",amount:1},4995,"Basic MyEMemorial Plan"],
    [{plan:"plus",returnUrl:"/create?mode=personal"},6995,"Plus Living MyEMemorial Plan"],
    [{plan:"premium"},8995,"Premium MyEMemorial Plan"],
    [{plan:"plus",toPlan:"plus",checkoutType:"upgrade",memorialId:7,fromPlan:"free"},2000,"MyEMemorial upgrade from Basic to Plus"],
    [{plan:"extra_videos",quantity:2,memorialId:7},1990,"20 extra Video Memory minutes"],
  ]) {
    const before=calls.length;
    const response=await send(body);
    assert.equal(response.status,428);
    const {summary,issued,version,signature}=await response.json();
    assert.equal(summary.cents,price);
    assert.equal(summary.item,label);
    const purchaseAcceptance={version,signature,issued,accepted:true};
    for(const change of [{accepted:false},{version:"old"},{signature:"bad"},{issued:0}]) {
      assert.equal((await send({...body,purchaseAcceptance:{...purchaseAcceptance,...change}})).status,428);
    }
    assert.equal((await send({plan:"premium",memorialId:123,purchaseAcceptance})).status,428);
    assert.equal(calls.length,before);
    assert.equal((await send({...body,purchaseAcceptance})).status,200);
    assert.equal(calls.length,before+1);
    const session=calls.at(-1);
    assert.equal(session.line_items[0].price_data.unit_amount,price);
    assert.equal(session.metadata.refund_policy_version,version);
    assert.equal(session.metadata.final_sale_accepted,"yes");
    assert.ok(Date.parse(session.metadata.accepted_at));
  }
  const quote={item:"Test",cents:2995,taxable:true};
  const offer=await confirmPurchase({},quote,"abc").json();
  const accepted={purchaseAcceptance:{...offer,accepted:true}};
  assert.equal(confirmPurchase(accepted,{...quote,cents:9995},"abc").status,428);
  assert.equal(confirmPurchase(accepted,quote,"different").status,428);
  assert.equal((await send({plan:"advertiser",amount:9900})).status,200);
  assert.equal(calls.at(-1).metadata.final_sale_accepted,undefined);
  console.log("PASS plan prices, living, upgrade, video, rejection, metadata and advertising");
})().catch(e=>{console.error(e);process.exitCode=1;});
