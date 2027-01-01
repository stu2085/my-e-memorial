import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseBingBacklinks,newBingSources} from "../lib/outreach/bing-backlinks.ts";
const h = '"Domain","https://www.myememorial.com/ BacklinksCount","http://everloved.com BacklinksCount","http://forevermissed.com BacklinksCount"\r\n';
const rows = [
  '"https://www.example.org","0","2","3"',
  '"http://example.org","0","4","1"',
  '"https://already.org","1","2","0"',
  '"https://none.org","0","0","0"',
  '"https://34.149.235.151","0","923","0"',
  '"https://everloved.com","0","0","6"',
].join("\r\n");
const p = parseBingBacklinks("\uFEFF"+h+rows);
assert.equal(p.sources.length,1);
assert.deepEqual(p.sources[0],{domain:"example.org",website_url:"https://example.org",everloved_backlinks:4,forevermissed_backlinks:3});
assert.equal(newBingSources(p.sources,["https://www.example.org/contact"]).length,0);
assert.throws(()=>parseBingBacklinks(h+'"https://example.org","0","oops","3"'));
assert.throws(()=>parseBingBacklinks(h.replace("everloved.com","unrelated.com")+rows));
assert.throws(()=>parseBingBacklinks(h+'"https://example.org","0","2'));
if (process.argv[2]) {
  const report = parseBingBacklinks(readFileSync(process.argv[2],"utf8"));
  assert.equal(report.total,899);
  assert.equal(report.sources.length,893);
  console.log("Actual Bing export:",{total:report.total,eligible:report.sources.length,excluded:report.excluded});
}
console.log("Bing report format, duplicates, existing domains, own backlinks, unsafe hosts and invalid input tests passed.");
