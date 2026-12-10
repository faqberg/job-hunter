import test from 'node:test';
import assert from 'node:assert/strict';
import {cardSelector,discoverCardSelector} from '../src/sources/linkedin-cards.ts';
const latest='mqxg4z mqxf1z mqxiam mqxkrd mqxkrc mqxjhw mqxjis mqxjjo mqxjkk mqxud mqxfv8 mqxjsp mqxazb';
const unrelated='mqxjhz mqxjiv mqxjjt mqxjkp mqxkrd mqxkrc mqxjhw mqxjis mqxjjo mqxjkk mqxud mqxfv8 mqxjsp mqxazb';
const shared='mqxkrd mqxkrc mqxjhw mqxjis mqxjjo mqxjkk mqxud mqxfv8 mqxjsp mqxazb';
const matches=(classes:string,selector:string,tag='DIV',role='button',tabindex=true)=>tag==='DIV'&&role==='button'&&tabindex&&selector.split(',').some(s=>s.trim().split('.').slice(1).every(c=>classes.split(/\s+/).includes(c)));
test('Dec 10 card signature matches, shared and unrelated classes do not',()=>{assert.ok(matches(latest,cardSelector));assert.equal(matches(unrelated,cardSelector),false);assert.equal(matches(shared,cardSelector),false);assert.equal(matches(latest,cardSelector,'BUTTON'),false);assert.equal(matches(latest,cardSelector,'DIV','button',false),false);});
test('Dec 10 last report: 134 card signatures in 7 first snapshots, not unique jobs',()=>{const pages=[25,25,25,25,8,25,1];assert.equal(pages.flatMap(n=>[...Array(n).fill(latest),unrelated,unrelated,shared]).filter(c=>matches(c,cardSelector)).length,134);});
// Minimal DOM doubles for the self-contained browser detector. Real geometry,
// scrolling and click points are additionally exercised in a Chromium fixture.
function withDom(specs:{classes?:string;label?:string;title?:string;x?:number;y?:number;hidden?:boolean;id?:string}[],fn:()=>void){
 const saved=new Map(['document','innerWidth','getComputedStyle','CSS'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const rect=(x:number,y:number,w:number,h:number)=>({left:x,right:x+w,top:y,bottom:y+h,width:w,height:h});
 const body={},root={};const rows:any[]=[];
 const parent={contains:(el:any)=>rows.includes(el),getBoundingClientRect:()=>rect(0,0,500,900),parentElement:body};
 for(const [i,s] of specs.entries()){
  const button={tagName:'BUTTON',getClientRects:()=>[1],getAttribute:(k:string)=>k==='aria-label'?s.label||'':null};
  rows.push({tagName:'DIV',classList:(s.classes||'future card').split(' '),innerText:`${s.title||'Backend '+i}\nEmpresa ${i}\nCABA`,parentElement:parent,nextElementSibling:null,hidden:s.hidden,getBoundingClientRect:()=>rect(s.x??10,s.y??i*100,440,90),getClientRects:()=>[1],getAttribute:(k:string)=>k==='data-job-id'?s.id||null:null,querySelectorAll:(sel:string)=>sel==='button[aria-label]'&&s.label?[button]:[]});
 }
 const document={body,documentElement:root,querySelectorAll:(sel:string)=>rows.filter(r=>matches(r.classList.join(' '),sel))};
 Object.assign(globalThis,{document,innerWidth:1366,getComputedStyle:(el:any)=>({visibility:el.hidden?'hidden':'visible'}),CSS:{escape:(s:string)=>s}});
 try{fn();}finally{for(const [k,d] of saved){if(d)Object.defineProperty(globalThis,k,d);else delete (globalThis as any)[k];}}
}
test('known selector wins for the new observed layout',()=>withDom([{classes:latest},{classes:latest},{classes:unrelated}],()=>{const r=discoverCardSelector(cardSelector);assert.equal(r.mode,'known');assert.equal(r.count,2);assert.equal(r.selector,cardSelector);}));
test('unknown CSS family recognized only with repeated aligned job evidence',()=>withDom([{label:'Descartar empleo'},{label:'Dismiss job'},{classes:'unrelated action',label:'Guardar'}],()=>{const r=discoverCardSelector(cardSelector);assert.equal(r.mode,'structural');assert.equal(r.count,2);assert.equal(r.selector,'div[role="button"][tabindex].card.future');}));
test('generic buttons, lone unknown dismiss card, and ambiguous families are not clicked',()=>{
 for(const specs of [[{label:'Guardar'},{label:'Guardar'}],[{label:'Descartar empleo'}],[{label:'Descartar empleo'},{label:'Descartar empleo'},{classes:'other family',label:'Descartar empleo'},{classes:'other family',label:'Descartar empleo'}],[{label:'Descartar empleo'},{label:'Descartar empleo',x:900}],[{label:'Descartar empleo'},{label:'Descartar empleo',y:10}],[{label:'Descartar empleo'},{label:'Descartar empleo'},{label:'Guardar'}]])withDom(specs,()=>assert.equal(discoverCardSelector(cardSelector).mode,'unrecognized'));
});
test('single unknown card with explicit numeric rendered job ID is allowed',()=>withDom([{id:'123456'}],()=>{const r=discoverCardSelector(cardSelector);assert.equal(r.mode,'structural');assert.equal(r.count,1);}));
