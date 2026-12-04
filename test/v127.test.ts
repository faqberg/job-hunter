import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanCardTitle,cardIdentity,isSelectedCard,selectionEvidence,activateRenderedCards,uniqueCardCandidates} from '../src/sources/linkedin-cards.ts';
const title='Forward Deployed Engineer (TypeScript + AI) - Remote - Latin America';
const selected={index:0,key:`Seleccionado, ${title} (empleo verificado)\nFullStack\nBuenos Aires`};
const unselected={index:0,key:`${title} (empleo verificado)\nFullStack\nBuenos Aires`};
test('real audit title decoration is removed, technical parentheses retained',()=>{
 assert.equal(cleanCardTitle(selected.key.split('\n')[0]),title);
 assert.equal(selectionEvidence(selected.key.split('\n')[0],'4482188039',`${title} | FullStack | LinkedIn`,[title]),true);
 assert.equal(cleanCardTitle('Seleccionado, Staff Software Engineer (empleo verificado)'),'Staff Software Engineer');
});
test('selected and unselected versions have same identity',()=>{assert.equal(cardIdentity(selected),cardIdentity(unselected));assert.equal(isSelectedCard(selected),true);assert.equal(isSelectedCard(unselected),false);});
test('English accessibility decoration',()=>assert.equal(cleanCardTitle('Selected, Engineer (verified job)'),'Engineer'));
test('conflicting real panel still rejected',()=>assert.equal(selectionEvidence(selected.key.split('\n')[0],'4482188039',`${title} | FullStack | LinkedIn`,['Other title']),false));
test('known selected card is skipped; next two cards receive click budget',async()=>{
 let current='4482188039';const clicked:number[]=[];
 const rows=()=>[{...selected,key:(current==='4482188039'?'Seleccionado, ':'')+unselected.key},{index:1,key:(current==='101'?'Seleccionado, ':'')+'Job B (empleo verificado)\nCompany B'},{index:2,key:(current==='102'?'Seleccionado, ':'')+'Job C\nCompany C'}];
 const r=await activateRenderedCards({read:async()=>rows(),activate:async c=>{clicked.push(c.index);return current=String(100+c.index);},guard:()=>{},known:['4482188039'],currentId:()=>current,limit:2});
 assert.deepEqual(clicked,[1,2]);assert.deepEqual(r.ids,['4482188039','101','102']);assert.equal(r.attempts,2);
});
test('ambiguous identities after removing decoration are excluded',()=>assert.deepEqual(uniqueCardCandidates([selected,{...unselected,index:1}]),[]));
test('unknown selected card is not skipped automatically',async()=>{let calls=0;const r=await activateRenderedCards({read:async()=>[selected],activate:async()=>{calls++;return '123';},guard:()=>{},known:[],currentId:()=> '123',limit:2});assert.equal(calls,1);assert.deepEqual(r.ids,['123']);});
