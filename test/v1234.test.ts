import test from 'node:test';
import assert from 'node:assert/strict';
import {cardSelector,activateRenderedCards} from '../src/sources/linkedin-cards.ts';
const card='makg4m makf1m makh99 makkqi makkqh makjhj makjif makjjb makjj7 makt0 makfvv makjsc makayy';
const other='makjhm makjii makjjg makjkc makkqi makkqh makjhj makjif makjjb makjj7 makt0 makfvv makjsc makayy';
const shared='makkqi makkqh makjhj makjif makjjb makjj7 makt0 makfvv makjsc makayy';
function matches(classes:string,tag='DIV',role='button',tabindex=true){return tag==='DIV'&&role==='button'&&tabindex&&cardSelector.split(',').some(s=>s.trim().split('.').slice(1).every(c=>classes.split(/\s+/).includes(c)));}
test('Dec 9 card signature matches, adjacent action and shared button styles do not',()=>{assert.ok(matches(card));assert.equal(matches(other),false);assert.equal(matches(shared),false);assert.equal(matches(card,'BUTTON'),false);assert.equal(matches(card,'DIV','button',false),false);});
test('Dec 9 first-snapshot structural counts: 537 result cards across 31 pages',()=>{const counts=[...Array(13).fill(25),2,2,11,11,1,1,5,5,24,22,17,10,13,21,20,16,23,8];assert.equal(counts.length,31);assert.equal(counts.flatMap(n=>[...Array(n).fill(card),other,other]).filter(c=>matches(c)).length,537);});
test('recognized new cards can all be selected in full mode, excluding known employers and the selected job',async()=>{const rows=Array.from({length:25},(_,i)=>({index:i,key:(i===0?'Seleccionado, ':'')+'Puesto '+i+'\nEmpresa '+i+'\nCABA',company:'Empresa '+i}));let current='100';const clicked:number[]=[];const r=await activateRenderedCards({read:async()=>rows,known:['100'],currentId:()=>current,guard:()=>{},limit:25,exclude:r=>r.index===3,activate:async r=>{clicked.push(r.index);return current=String(100+r.index);}});assert.equal(r.candidates,25);assert.equal(r.attempts,23);assert.equal(r.ids.length,24);assert.ok(!clicked.includes(0)&&!clicked.includes(3));});
