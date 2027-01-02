import test from 'node:test';
import assert from 'node:assert/strict';
import { runResearchPilot, readCompleteSnapshot } from '../lib/outreach/research-pilot.ts';
const snapshot={reserve:0,target:50,autoApprove:true};
const row=(domain,a=1,b=1,status='pending')=>({domain,status,everloved_backlinks:a,forevermissed_backlinks:b});
const run=(rows=[],opts={})=>{const events=[];return runResearchPilot({readDatabase:opts.readDatabase??(async()=>snapshot),readQueue:opts.readQueue??(async()=>({rows,count:rows.length})),log:e=>events.push(e)}).then(result=>({result,events}));};
test('selects up to five real queue records; no qualification, approval or sending is claimed',async()=>{const {result,events}=await run(['a.org','b.org','c.org','d.org','e.org','f.org'].map(x=>row(x)));assert.equal(result.mode,'queue_read_only');assert.equal(result.status,'ok');assert.equal(result.queueCount,6);assert.equal(result.selected,5);assert.equal(result.qualificationPerformed,false);assert.equal(result.newApprovals,0);assert.equal(result.emailsSent,0);assert.equal(events.filter(x=>x.outcome==='selected_for_research').length,5);assert.ok(events.every(e=>e.runId===result.runId));});
test('prioritizes relevance, dual competitors, total backlinks, then domain',async()=>{const {events}=await run([row('a.com',100,100),row('funeral-z.com',5,0),row('grief-z.com',1,1),row('grief-a.com',3,3),row('grief-b.com',50,0),row('grief-c.com',3,3)]);assert.deepEqual(events.filter(e=>e.outcome==='selected_for_research').map(e=>e.domain),['grief-a.com','grief-c.com','grief-z.com','grief-b.com','funeral-z.com']);});
test('continues after malformed or duplicate row without logging its content',async()=>{const {result,events}=await run([row('a.com'),row('bad address'),row('a.com'),row('b.com'),row('c.com',1,-1),row('d.com',1,2,'qualified')]);assert.equal(result.selected,2);assert.equal(result.skipped,4);assert.ok(!JSON.stringify(events).includes('bad address'));});
test('valid due deferred row can be selected',async()=>{const {result}=await run([row('a.com',1,1,'deferred')]);assert.equal(result.selected,1);});
test('database failure prevents queue read',async()=>{const {result}=await run([],{readDatabase:async()=>{throw Error('secret')},readQueue:async()=>assert.fail('unexpected read')});assert.equal(result.status,'database_unavailable');assert.ok(!JSON.stringify(result).includes('secret'));});
test('invalid snapshot prevents queue read',async()=>{const {result}=await run([],{readDatabase:async()=>({...snapshot,reserve:-1}),readQueue:async()=>assert.fail('unexpected read')});assert.equal(result.status,'database_unavailable');});
test('queue read error fails without claiming success',async()=>{const {result,events}=await run([],{readQueue:async()=>{throw Error('secret')}});assert.equal(result.status,'queue_unavailable');assert.equal(events.at(-1).state,'failed');assert.ok(!JSON.stringify(events).includes('secret'));});
test('incomplete or oversized queue fails visibly',async()=>{for(const count of [2,1001,-1]){const {result}=await run([],{readQueue:async()=>({rows:[row('a.com')],count})});assert.equal(result.status,'queue_unavailable');}});
test('empty queue is valid but does not imply approvals',async()=>{const {result}=await run();assert.equal(result.status,'ok');assert.equal(result.selected,0);assert.equal(result.qualificationPerformed,false);});

test("diagnostic includes previously reviewed domains supplied by the guarded selector",async()=>{const {result}=await run([row("legacy.org",1,1,"needs_review")]);assert.equal(result.selected,1);assert.equal(result.qualificationPerformed,false);});

test('complete snapshots continue past 1000 rows',async()=>{
 const inventory=Array.from({length:1234},(_,i)=>row("domain-"+String(i).padStart(4,"0")+".org"));
 const rows=await readCompleteSnapshot(async(from,to)=>({data:inventory.slice(from,to+1),count:inventory.length,error:null}));
 assert.equal(rows.length,1234);
 const {result}=await run(rows);assert.equal(result.status,"ok");assert.equal(result.queueCount,1234);
});
test('snapshot rejects incomplete or changing pages',async()=>{
 await assert.rejects(readCompleteSnapshot(async()=>({data:[row("one.org")],count:2,error:null})));
 await assert.rejects(readCompleteSnapshot(async(from)=>({data:Array.from({length:500},(_,i)=>row("domain-"+(i+from)+".org")),count:from===0?1200:1201,error:null})));
});
