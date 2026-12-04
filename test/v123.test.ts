import test from 'node:test';
import assert from 'node:assert/strict';
import {collectRenderedIds} from '../src/sources/linkedin-scroll.ts';
import {jobId,parseVisibleDate} from '../src/sources/linkedin-browser.ts';
const href=(id:number)=>`https://www.linkedin.com/jobs/search-results/?currentJobId=${id}`;
test('virtualized list collects cards that disappear while scrolling',async()=>{
 let page=0;const groups=[[1,2,3],[3,4,5],[5,6,7],[7,8,9]];
 const read=async(advance:boolean)=>{const old=page;const atEnd=page===groups.length-1;const hrefs=groups[page].map(href);if(advance&&!atEnd)page++;return {hrefs,scrollable:true,atEnd,moved:page!==old};};
 const r=await collectRenderedIds(read,jobId,async()=>{},()=>{});
 assert.equal(r.initial,3);assert.deepEqual(r.ids,['1','2','3','4','5','6','7','8','9']);assert.equal(r.end,true);
});
test('bounded scroll when list never ends',async()=>{let n=0;const r=await collectRenderedIds(async(a)=>({hrefs:[href(++n)],scrollable:true,atEnd:false,moved:a}),jobId,async()=>{},()=>{},3);assert.equal(r.steps,3);assert.equal(r.end,false);});
test('access guard stops the collection',async()=>{let n=0;await assert.rejects(collectRenderedIds(async()=>({hrefs:[href(1)],scrollable:true,atEnd:false,moved:true}),jobId,async()=>{},()=>{if(++n===4)throw new Error('blocked');}),/blocked/);});
test('no identifiable list returns mounted ids without claiming scroll',async()=>{const r=await collectRenderedIds(async()=>({hrefs:[href(1),href(1),href(2)],scrollable:false,atEnd:true,moved:false}),jobId,async()=>{},()=>{});assert.deepEqual(r.ids,['1','2']);assert.equal(r.scrollable,false);});
test('shared timestamp does not prove original publication date',()=>{assert.equal(parseVisibleDate('Buenos Aires · Compartido hace 23 horas',undefined),null);assert.ok(parseVisibleDate('Buenos Aires · hace 20 horas · Promocionado',undefined));});
