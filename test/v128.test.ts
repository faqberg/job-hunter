import test from 'node:test';
import assert from 'node:assert/strict';
import {activateRenderedCards} from '../src/sources/linkedin-cards.ts';
const rows=[{index:0,key:'Backend Developer\nCompany A'},{index:1,key:'Backend Engineer – AI\nCompany B'},{index:2,key:'Engineer C\nCompany C'}];
test('safe pre-click skip does not terminate other candidates',async()=>{const seen:number[]=[];const r=await activateRenderedCards({read:async()=>rows,activate:async c=>{seen.push(c.index);return c.index===0?{skip:'sin superficie segura (sin clic)'}:String(100+c.index);},guard:()=>{},limit:3});assert.deepEqual(seen,[0,1,2]);assert.deepEqual(r.ids,['101','102']);assert.equal(r.attempts,3);assert.equal(r.failures.length,1);});
test('uncertain click stops, including after a safe pre-click skip',async()=>{const seen:number[]=[];const r=await activateRenderedCards({read:async()=>rows,activate:async c=>{seen.push(c.index);return c.index===0?{skip:'sin clic'}:null;},guard:()=>{},limit:3});assert.deepEqual(seen,[0,1]);assert.equal(r.attempts,2);assert.equal(r.failures.length,2);});
test('skipped cards still consume the bounded attempt budget',async()=>{const r=await activateRenderedCards({read:async()=>rows,activate:async()=>({skip:'sin clic'}),guard:()=>{},limit:2});assert.equal(r.attempts,2);assert.equal(r.ids.length,0);});
