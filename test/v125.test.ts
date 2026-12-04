import test from 'node:test';
import assert from 'node:assert/strict';
import {activateRenderedCards,uniqueCardCandidates} from '../src/sources/linkedin-cards.ts';
test('cards without links: ordinary UI selections add distinct IDs',async()=>{
 const rows=[{index:0,key:'Job A\nCompany A'},{index:1,key:'Job B\nCompany B'},{index:2,key:'Job C\nCompany C'}];
 const result=await activateRenderedCards({read:async()=>rows,activate:async c=>String(100+c.index),guard:()=>{},known:['100'],limit:3});
 assert.deepEqual(result.ids,['100','101','102']);assert.equal(result.attempts,3);
});
test('ambiguous card identities excluded',()=>assert.deepEqual(uniqueCardCandidates([{index:0,key:'A'},{index:1,key:'A'},{index:2,key:'B'}]),[{index:2,key:'B'}]));
test('stop when selection not confirmed',async()=>{const r=await activateRenderedCards({read:async()=>[{index:0,key:'A'},{index:1,key:'B'}],activate:async()=>null,guard:()=>{},limit:4});assert.equal(r.attempts,1);assert.equal(r.failures.length,1);});
test('guard prevents further selections',async()=>{let blocked=false;await assert.rejects(activateRenderedCards({read:async()=>[{index:0,key:'A'}],activate:async()=>{blocked=true;return '123';},guard:()=>{if(blocked)throw Error('blocked');},limit:3}),/blocked/);});
test('cap limits card selections',async()=>{const r=await activateRenderedCards({read:async()=>[{index:0,key:'A'},{index:1,key:'B'}],activate:async c=>String(c.index),guard:()=>{},limit:1});assert.equal(r.attempts,1);});
