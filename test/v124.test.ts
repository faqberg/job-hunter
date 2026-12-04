import test from 'node:test';
import assert from 'node:assert/strict';
import {collectRenderedIds} from '../src/sources/linkedin-scroll.ts';
import {jobId} from '../src/sources/linkedin-browser.ts';
test('single id after scroll warns about incomplete coverage and preserves diagnostics',async()=>{
 const r=await collectRenderedIds(async()=>({hrefs:['/jobs/view/123/'],scrollable:true,atEnd:true,moved:false,diagnostic:{markersInList:1}}),jobId,async()=>{},()=>{});
 assert.equal(r.ids.length,1);assert.equal(r.end,true);assert.match(r.coverageWarning!,/no verificada/);assert.equal(r.diagnostic.first.markersInList,1);
});
test('unrecognized scroller is not reported as fully traversed',async()=>{
 const r=await collectRenderedIds(async()=>({hrefs:[],scrollable:false,atEnd:true,moved:false}),jobId,async()=>{},()=>{});
 assert.equal(r.end,false);assert.ok(r.coverageWarning);
});
