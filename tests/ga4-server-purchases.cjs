const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {buildGa4Purchase:build,parseGa4Context:parse}=require('../lib/ga4-purchase.ts');
const {checkoutGa4Metadata:metadata}=require('../lib/ga4-server-config.ts');
const {deliverGa4Purchase:deliver}=require('../lib/ga4-delivery.ts');
const {POST}=require('../app/api/stripe-analytics-webhook/route.ts');
const now=Math.floor(Date.now()/1000);
const session=(o={})=>({id:'cs_live_simulated',livemode:true,payment_status:'paid',amount_total:7415,currency:'usd',total_details:{amount_tax:420},metadata:{checkoutType:'standard',plan:'plus',ga4_owner:'server',ga4_client_id:'123456789.1793000000',ga4_session_id:String(now)},...o});
class DB{
 constructor(){this.rows=new Map();this.fail=false}
 from(){const db=this;return {
 async upsert(row){if(db.fail)return{error:{}};if(!db.rows.has(row.transaction_id))db.rows.set(row.transaction_id,{...row,attempts:0});return{error:null}},
 select(){return{eq:(_,id)=>({single:async()=>({data:db.rows.get(id),error:null})})}},
 update(fields){let id;return{eq(k,v){if(k==='transaction_id'){id=v;return this}const r=db.rows.get(id);if(r?.lease_token===v)Object.assign(r,fields);return Promise.resolve({error:null})}}}
 }}
 async rpc(_,a){const r=this.rows.get(a.p_transaction_id);if(r.status!=='pending'&&!(r.status==='processing'&&r.lease_until<Date.now()))return{data:[],error:null};Object.assign(r,{status:'processing',lease_token:a.p_lease_token,lease_until:Date.now()+120000,attempts:r.attempts+1});return{data:[{...r}],error:null}}
}
let n=0;async function test(name,fn){await fn();console.log('PASS',name);n++}const ok=async()=>new Response(null,{status:204});
(async()=>{
 await test('tax excluded; actual discounted total used',()=>{assert.equal(build(session(),now).payload.events[0].params.value,69.95);assert.equal(build(session({amount_total:5000,total_details:{amount_tax:0}}),now).payload.events[0].params.value,50)});
 await test('Stripe test and unpaid sessions excluded',()=>{assert.equal(build(session({livemode:false}),now),null);assert.equal(build(session({payment_status:'unpaid'}),now),null)});
 await test('purchase categories are accurate',()=>{
   const standard = build(session(),now);
   assert.equal(standard.payload.events[0].params.purchase_category,'new_paid_memorial');
   assert.equal(standard.payload.events.filter(e=>e.name==='new_paid_memorial_purchase').length,1);
   assert.equal(standard.payload.events[1].params.value,undefined);

   for(const [fromPlan,toPlan] of [
     ['free','basic'],['free','plus'],['free','premium'],
     ['basic','plus'],['basic','premium'],['plus','premium']
   ]){
     const p=build(session({
       metadata:{...session().metadata,checkoutType:'upgrade',fromPlan,toPlan}
     }),now);
     assert.equal(p.payload.events[0].params.purchase_category,
       fromPlan==='free'?'new_paid_memorial':'paid_plan_upgrade');
     assert.equal(p.payload.events[0].params.plan,toPlan);
     assert.equal(p.payload.events.filter(e=>e.name==='new_paid_memorial_purchase').length,fromPlan==='free'?1:0);
   }

   const presentation=build(session({
     metadata:{...session().metadata,checkoutType:'celebration_presentation'}
   }),now);
   assert.equal(presentation.payload.events[0].params.purchase_category,'standalone_presentation');
   assert.equal(presentation.payload.events.length,1);
 });
 await test('invalid upgrades, gifts, extras, renewals excluded',()=>{for(const type of ['upgrade','gift','extra_videos','renewal'])assert.equal(build(session({metadata:{checkoutType:type,plan:'plus'}}),now),null)});
 await test('gift and video pack purchase classifications',()=>{
   for(const [details,category,itemId] of [
     [{checkoutType:'gift',plan:'plus',giftType:'personal'},'gift_purchase','gift_plus'],
     [{checkoutType:'extra_videos',plan:'extra_videos'},'additional_video_minutes','extra_videos'],
     [{checkoutType:'premium_video_pack'},'additional_video_minutes','premium_video_pack']
   ]){
     const p=build(session({
       metadata:{...session().metadata,...details}
     }),now);
     assert.equal(p.payload.events[0].params.purchase_category,category);
     assert.equal(p.payload.events[0].params.items[0].item_id,itemId);
     assert.equal(p.payload.events.length,1);
   }
 });
 await test('presentations supported',()=>{const p=build(session({amount_total:2995,total_details:{amount_tax:0},metadata:{checkoutType:'celebration_presentation',ga4_owner:'server',ga4_client_id:'123.456'}}),now);assert.equal(p.payload.events[0].params.items[0].item_id,'celebration_presentation');assert.equal(p.payload.events[0].params.value,29.95)});
 await test('missing and PII-like identifiers rejected',()=>{assert.equal(parse({clientId:'customer@example.com'}),null);assert.equal(build(session({metadata:{checkoutType:'standard',plan:'plus'}}),now).payload,null)});

 await test('handoff only with production flag and live HTTPS origin',()=>{
   Object.assign(process.env,{
     STRIPE_ANALYTICS_WEBHOOK_SECRET:'whsec_mock',
     GA4_API_SECRET:'mock',
     GA4_SERVER_PURCHASES_ENABLED:'true',
     VERCEL_ENV:'production'
   });

   const options = {
     headers: {cookie:'myem_analytics=granted'}
   };

   const context = {clientId:'123.456'};

   assert.equal(metadata(
     new Request('https://www.myememorial.com/api/checkout',options),
     context
   ).ga4_owner,'server');

   assert.deepEqual(metadata(
     new Request('http://localhost:3000/api/checkout',options),
     context
   ),{});

   process.env.VERCEL_ENV='preview';

   assert.deepEqual(metadata(
     new Request('https://www.myememorial.com/api/checkout',options),
     context
   ),{});
 });

 for (const [name, headers, defaultAllowed, expected] of [
   ['explicit permission', {cookie:'myem_analytics=granted'}, false, true],
   ['explicit decline', {cookie:'myem_analytics=denied','x-vercel-ip-country':'US'}, true, false],
   ['Approved US state default enabled', {'x-vercel-ip-country':'US','x-vercel-ip-country-region':'PA'}, true, true],
   ['Unapproved US state', {'x-vercel-ip-country':'US','x-vercel-ip-country-region':'WA'}, true, false],
   ['Unknown US state', {'x-vercel-ip-country':'US'}, true, false],
   ['US default disabled', {'x-vercel-ip-country':'US'}, false, false],
   ['unknown country', {}, true, false],
   ['European default denied', {'x-vercel-ip-country':'DE'}, true, false],
   ['Global Privacy Control', {cookie:'myem_analytics=granted','sec-gpc':'1'}, true, false],
   ['Do Not Track', {cookie:'myem_analytics=granted','dnt':'1'}, true, false]
 ]) {
   await test('purchase privacy: '+name,()=>{
     process.env.VERCEL_ENV='production';
     process.env.MYEM_US_ANALYTICS_DEFAULT=String(defaultAllowed);
     process.env.MYEM_US_ANALYTICS_STATES='PA';

     const result=metadata(
       new Request(
         'https://www.myememorial.com/api/checkout',
         {headers}
       ),
       {clientId:'123.456'}
     );

     if(expected) {
       assert.equal(result.ga4_owner,'server');
     } else {
       assert.deepEqual(result,{});
     }
   });
 }

 delete process.env.MYEM_US_ANALYTICS_DEFAULT;
 delete process.env.MYEM_US_ANALYTICS_STATES;
 process.env.VERCEL_ENV='preview';

 await test('analytics webhook disabled outside production',async()=>assert.equal((await POST(new Request('http://localhost/api',{method:'POST'}))).status,503));
 await test('local webhook excluded even with production-like environment',async()=>{process.env.VERCEL_ENV='production';assert.equal((await POST(new Request('http://localhost:3000/api',{method:'POST'}))).status,503)});
 await test('invalid Stripe signature rejected before database',async()=>{Object.assign(process.env,{VERCEL_ENV:'production',STRIPE_ANALYTICS_WEBHOOK_SECRET:'whsec_mock',STRIPE_SECRET_KEY:'sk_test_mock',NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'mock'});assert.equal((await POST(new Request('https://www.myememorial.com/api',{method:'POST',headers:{'stripe-signature':'bad'},body:'{}'}))).status,400)});
 await test('duplicate webhook events send once',async()=>{const db=new DB();let count=0;const send=async()=>{count++;return ok()};await deliver(db,session(),'evt_1',now,'mock',send);await deliver(db,session(),'evt_2',now,'mock',send);assert.equal(count,1);assert.equal(db.rows.get(session().id).status,'http_accepted')});
 await test('concurrent deliveries cannot both send',async()=>{const db=new DB();let count=0;const send=async()=>{count++;await new Promise(r=>setTimeout(r,10));return ok()};await Promise.allSettled([deliver(db,session(),'evt_1',now,'mock',send),deliver(db,session(),'evt_2',now,'mock',send)]);assert.equal(count,1)});
 await test('network failure remains pending and retries',async()=>{const db=new DB();await assert.rejects(deliver(db,session(),'evt_1',now,'mock',async()=>{throw Error('offline')}));assert.equal(db.rows.get(session().id).status,'pending');await deliver(db,session(),'evt_1',now,'mock',ok);assert.equal(db.rows.get(session().id).attempts,2)});
 await test('permanent Google rejection logged without blind retries',async()=>{const db=new DB();let count=0;const send=async()=>{count++;return new Response(null,{status:400})};assert.equal(await deliver(db,session(),'evt',now,'mock',send),'rejected');await deliver(db,session(),'evt_again',now,'mock',send);assert.equal(count,1)});
 await test('temporary Google failure stays retryable',async()=>{const db=new DB();await assert.rejects(deliver(db,session(),'evt',now,'mock',async()=>new Response(null,{status:503})));assert.equal(db.rows.get(session().id).status,'pending')});
 await test('database failure sends nothing',async()=>{const db=new DB();db.fail=true;let count=0;await assert.rejects(deliver(db,session(),'evt_1',now,'mock',async()=>{count++;return ok()}));assert.equal(count,0)});
 await test('legacy purchase logged but not resent',async()=>{const db=new DB();assert.equal(await deliver(db,session({metadata:{checkoutType:'standard',plan:'plus'}}),'evt',now,'mock',()=>{throw Error('must not send')}),'skipped')});
 await test('old retries expire instead of reporting as new sales',async()=>{assert.equal(await deliver(new DB(),session(),'evt',now-49*3600,'mock',()=>{throw Error('must not send')}),'expired')});
 await test('browser handoff suppresses GA4 but preserves Google Ads',()=>{const map=new Map(),store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),key:i=>[...map.keys()][i],get length(){return map.size}};const calls=[];global.window={__myemTrackingPreferences:{analytics:true,advertising:true},location:{protocol:'https:',hostname:'www.myememorial.com'},localStorage:store,sessionStorage:store,dispatchEvent(){},dataLayer:[{0:'config',1:'G-SLX50BGDQK'}],gtag:(...a)=>{calls.push(a);a[2].event_callback()}};process.env.NODE_ENV='production';const h=require('../lib/purchase-tracking.ts');h.rememberVerifiedPurchase({paid:true,livemode:true,checkoutType:'standard',ga4Owner:'server',transactionId:'cs_live_handoff',conversionValue:69.95,conversionCurrency:'USD',plan:'plus'},'departed');h.flushPendingPurchases();assert.equal(calls.filter(a=>a[1]==='purchase').length,0);assert.equal(calls.filter(a=>a[1]==='conversion').length,1);delete global.window});
 await test('browser upgrade tracking and duplicate prevention',()=>{
   const map=new Map();
   const calls=[];
   const store={
     getItem:k=>map.get(k)??null,
     setItem:(k,v)=>map.set(k,v),
     removeItem:k=>map.delete(k),
     key:i=>[...map.keys()][i],
     get length(){return map.size}
   };
   global.window={__myemTrackingPreferences:{analytics:true,advertising:true},location:{protocol:'https:',hostname:'www.myememorial.com'},
     localStorage:store,
     sessionStorage:store,
     dispatchEvent(){},
     dataLayer:[{0:'config',1:'G-SLX50BGDQK'}],
     gtag:(...a)=>{calls.push(a);a[2].event_callback()}
   };
   process.env.NODE_ENV='production';
   const h=require('../lib/purchase-tracking.ts');
   const base={
     paid:true,livemode:true,checkoutType:'upgrade',
     ga4Owner:'browser',memorialType:'living',
     conversionCurrency:'USD',plan:'plus',
     fromPlan:'free',conversionValue:69.95,
     transactionId:'cs_live_test_free_upgrade'
   };
   h.rememberVerifiedPurchase(base,'living');
   h.flushPendingPurchases();
   h.rememberVerifiedPurchase(base,'living');
   h.flushPendingPurchases();
   h.rememberVerifiedPurchase({
     ...base,fromPlan:'basic',conversionValue:20,
     transactionId:'cs_live_test_paid_upgrade'
   },'living');
   h.flushPendingPurchases();
   h.rememberVerifiedPurchase({
     ...base,ga4Owner:'server',
     transactionId:'cs_live_test_server_upgrade'
   },'living');
   h.flushPendingPurchases();
   h.rememberVerifiedPurchase({
     ...base,livemode:false,
     transactionId:'cs_test_upgrade'
   },'living');
   h.flushPendingPurchases();
   const purchases=calls.filter(a=>a[1]==='purchase');
   assert.equal(purchases.length,2);
   assert.equal(purchases[0][2].purchase_category,'new_paid_memorial');
   assert.equal(purchases[1][2].purchase_category,'paid_plan_upgrade');
   assert.equal(purchases[0][2].memorial_type,'living');
   const newSales=calls.filter(a=>a[1]==='new_paid_memorial_purchase');
   assert.equal(newSales.length,1);
   assert.equal(newSales[0][2].transaction_id,base.transactionId);
   assert.equal(newSales[0][2].value,undefined);
   assert.equal(calls.filter(a=>a[1]==='conversion').length,0);
   delete global.window;
 });

 for (const [name, preferences, ga4, ads, later] of [
   ['both allowed', {analytics:true,advertising:true}, true, true],
   ['analytics only', {analytics:true,advertising:false}, true, false],
   ['advertising only', {analytics:false,advertising:true}, false, true],
   ['both declined', {analytics:false,advertising:false}, false, false],
   ['preferences unavailable', undefined, false, false],
   ['delayed analytics permission', undefined, false, false, {analytics:true,advertising:false}],
   ['delayed advertising permission', undefined, false, false, {analytics:false,advertising:true}],
   ['delayed denial prevents replay', undefined, false, false, {analytics:false,advertising:false}]
 ]) {
   await test('browser purchase permissions: '+name,()=>{
     const map=new Map();
     const calls=[];
     const microsoft=[];
     const meta=[];

     const store={
       getItem:k=>map.get(k)??null,
       setItem:(k,v)=>map.set(k,v),
       removeItem:k=>map.delete(k),
       key:i=>[...map.keys()][i],
       get length(){return map.size}
     };

     const fbq=(...args)=>meta.push(args);
     fbq.callMethod=()=>{};

     global.window={
       __myemTrackingPreferences:preferences,
       location:{
         protocol:'https:',
         hostname:'www.myememorial.com'
       },
       localStorage:store,
       sessionStorage:store,
       dispatchEvent(){},
       dataLayer:[{0:'config',1:'G-SLX50BGDQK'}],
       gtag:(...args)=>{
         calls.push(args);
         args[2].event_callback();
       },
       uetq:{push:(...args)=>microsoft.push(args)},
       fbq
     };

     process.env.NODE_ENV='production';

     const previousPixel=process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID;
     process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID='mock';

     const path=require.resolve('../lib/purchase-tracking.ts');
     delete require.cache[path];

     try {
       const h=require(path);

       h.rememberVerifiedPurchase({
         paid:true,
         livemode:true,
         checkoutType:'standard',
         ga4Owner:'browser',
         transactionId:'cs_live_privacy_test',
         conversionValue:69.95,
         conversionCurrency:'USD',
         plan:'plus'
       },'departed');

       h.flushPendingPurchases();

       assert.equal(
         calls.filter(a=>a[1]==='purchase').length,
         ga4?1:0
       );

       assert.equal(
         calls.filter(a=>a[1]==='new_paid_memorial_purchase').length,
         ga4?1:0
       );

       assert.equal(
         calls.filter(a=>a[1]==='conversion').length,
         ads?1:0
       );

       assert.equal(microsoft.length,ads?1:0);
       assert.equal(meta.length,ads?1:0);

       if (!preferences ||
           (!preferences.analytics && !preferences.advertising)) {
         assert.equal(map.size,0);
       }

       if (later) {
         global.window.__myemTrackingPreferences=later;
         h.flushPendingPurchases();

         assert.equal(
           calls.filter(a=>a[1]==='purchase').length,
           later.analytics?1:0
         );

         assert.equal(
           calls.filter(a=>a[1]==='new_paid_memorial_purchase').length,
           later.analytics?1:0
         );

         assert.equal(
           calls.filter(a=>a[1]==='conversion').length,
           later.advertising?1:0
         );

         assert.equal(microsoft.length,later.advertising?1:0);
         assert.equal(meta.length,later.advertising?1:0);

         if (!later.analytics && !later.advertising) {
           assert.equal(map.size,0);

           global.window.__myemTrackingPreferences={
             analytics:true,
             advertising:true
           };

           h.flushPendingPurchases();

           assert.equal(calls.length,0);
           assert.equal(microsoft.length,0);
           assert.equal(meta.length,0);
           assert.equal(map.size,0);
         }
       }

     } finally {
       delete global.window;
       delete require.cache[path];

       if(previousPixel===undefined) {
         delete process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID;
       } else {
         process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID=previousPixel;
       }
     }
   });
 }


 for (const [name, preferences] of [
   ['stored purchase cleanup', {analytics:true,advertising:true}],
   ['temporary purchase cleanup', undefined]
 ]) {
   await test(name,()=>{
     const map=new Map([['unrelated-setting','preserve']]);
     const calls=[];

     const store={
       getItem:k=>map.get(k)??null,
       setItem:(k,v)=>map.set(k,v),
       removeItem:k=>map.delete(k),
       key:i=>[...map.keys()][i],
       get length(){return map.size}
     };

     global.window={
       __myemTrackingPreferences:preferences,
       location:{
         protocol:'https:',
         hostname:'www.myememorial.com'
       },
       localStorage:store,
       sessionStorage:store,
       dispatchEvent(){},
       dataLayer:[]
     };

     process.env.NODE_ENV='production';

     const path=require.resolve('../lib/purchase-tracking.ts');
     delete require.cache[path];

     try {
       const h=require(path);

       h.rememberVerifiedPurchase({
         paid:true,
         livemode:true,
         checkoutType:'standard',
         ga4Owner:'browser',
         transactionId:'cs_live_cleanup_test',
         conversionValue:69.95,
         conversionCurrency:'USD',
         plan:'plus'
       },'departed');

       assert.equal(
         map.has('myememorial:pending-purchase:cs_live_cleanup_test'),
         Boolean(preferences)
       );

       h.clearPendingPurchaseTracking();

       global.window.__myemTrackingPreferences={
         analytics:true,
         advertising:true
       };

       global.window.dataLayer=[
         {0:'config',1:'G-SLX50BGDQK'}
       ];

       global.window.gtag=(...args)=>calls.push(args);

       h.flushPendingPurchases();

       assert.equal(calls.length,0);
       assert.equal(map.size,1);
       assert.equal(map.get('unrelated-setting'),'preserve');

     } finally {
       delete global.window;
       delete require.cache[path];
     }
   });
 }

 console.log(n+' tests passed. All analytics HTTP mocked; no live data sent.');
})().catch(e=>{console.error(e);process.exitCode=1});
