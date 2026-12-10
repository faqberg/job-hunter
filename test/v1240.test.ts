import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {identifyPage,currentSelectionEvidence,confirmationEvidence,relocateCard,recoverableNoop} from '../src/sources/linkedin-identification.ts';
import {jobTabParts,selectionEvidence,cleanCardTitle,type CardCandidate} from '../src/sources/linkedin-cards.ts';
import {jobId} from '../src/sources/linkedin-browser.ts';
const fixed={scroll:async()=>({scrollable:false,atEnd:true,moved:false}),wait:async()=>{},guard:()=>{},parse:jobId,exclude:()=>false,selectedId:async()=>null};
const mk=(n:number,twins=false):CardCandidate[]=>Array.from({length:n},(_,i)=>({index:i,slot:`scroll:${8+i*100}:10`,key:`${twins?'Mismo puesto':`Puesto ${i}`}\nEmpresa\nCABA`,company:'Empresa'}));
const fixture=JSON.parse(readFileSync(new URL('./fixtures-v1240-integraciones.json',import.meta.url),'utf8')) as {cards:CardCandidate[];positions:string[][]};
const ocasa:CardCandidate={index:0,slot:'scroll:8:10',key:'Seleccionado, Senior Full Stack Developer | .NET & Azure\nSenior Full Stack Developer | .NET & Azure\nOCASA Life Sciences',company:'OCASA Life Sciences'};
const title=cleanCardTitle(ocasa.key.split('\n')[0]);
const tab=`${title} | OCASA Life Sciences | LinkedIn`;
test('Dec 10 actual OCASA selected card is confirmed without a redundant click',async()=>{
 assert.equal(currentSelectionEvidence(ocasa,[ocasa],'4498346769',tab,[title]),true);
 assert.equal(selectionEvidence(title,'4498346769',tab,[]),true);
 const r=await identifyPage({...fixed,expected:1,read:async()=>[ocasa],selectedId:async c=>currentSelectionEvidence(c,[ocasa],'4498346769',tab,[title])?'4498346769':null,activate:async()=>{throw Error('unnecessary click');}});
 assert.equal(r.complete,true);assert.equal(r.attempts,0);assert.deepEqual(r.ids,['4498346769']);
});
test('multiple pipes in title and employer, exact prefix, conflicting employer rejected',()=>{
 const t='Consultor/a SAP EC-CS Senior | SAP S/4HANA Private Cloud | Retail | Remoto LATAM con Viajes a Panamá - Argentina';
 const company='Empresa | División';const pageTitle=`${t} | ${company} | LinkedIn`;
 assert.deepEqual(jobTabParts(pageTitle,t),{title:t,company});
 assert.deepEqual(jobTabParts(tab),{title,company:'OCASA Life Sciences'});
 assert.equal(jobTabParts(pageTitle,'Otro título'),null);assert.equal(jobTabParts('Empleos | LinkedIn'),null);
 const card={index:1,key:t,company};const before=[ocasa,card];const input={card,before,after:before,priorId:'1',id:'2',pageTitle,detailTitles:[t],contextValid:true};
 assert.equal(confirmationEvidence(input).confirmed,true);
 assert.equal(confirmationEvidence({...input,pageTitle:`${t} | Otra empresa | LinkedIn`}).confirmed,false);
});
test('real Integraciones page 2: 67 historical geometry keys represent 25 occurrences; simulated remaining clicks resolve 23 + 2 excluded',async()=>{
 const {cards,positions}=fixture;assert.equal(cards.length,25);
 assert.equal(new Set(positions.flatMap(p=>p.map((slot,i)=>JSON.stringify([slot,i])))).size,67);
 let clicks=0,current='4500806878';const clicked:number[]=[];
 const read=async()=>cards.map((c,i)=>({...c,slot:positions[Math.min(clicks,2)][i]}));
 const known:Record<number,string>={0:'4500806878',1:'4500440391',2:'4497972753',3:'4482284154',4:'4498337463'};
 const r=await identifyPage({...fixed,expected:25,read,exclude:c=>c.company==='FullStack',selectedId:async c=>c.index===0&&current===known[0]?current:null,activate:async(c,before)=>{
  clicks++;clicked.push(c.index);const priorId=current;current=known[c.index]||String(9000000000+c.index);
  const t=cleanCardTitle(c.key.split('\n')[0]);const after=await read();
  return confirmationEvidence({card:c,before,after,priorId,id:current,pageTitle:`${t} | ${c.company} | LinkedIn`,detailTitles:[t],contextValid:true}).confirmed?current:null;
 }});
 assert.equal(r.identityMode,'page-occurrence');assert.equal(r.candidates,25);assert.equal(r.identified,23);assert.equal(r.excluded,2);assert.equal(r.unresolved,0);assert.equal(r.complete,true);assert.equal(clicks,22);assert.equal(new Set(clicked).size,22);
});
test('identical title and company at 25 distinct occurrences survive repeated reflow',async()=>{
 const cards=mk(25,true);let clicks=0;const read=async()=>cards.map((c,i)=>({...c,slot:`scroll:${8+i*100-clicks*15}:10`}));
 const r=await identifyPage({...fixed,expected:25,read,activate:async c=>{clicks++;return String(100+c.index);}});
 assert.equal(r.complete,true);assert.equal(r.ids.length,25);assert.equal(r.candidates,25);assert.equal(clicks,25);
});
test('unique cards can reorder; relocation follows occurrence rather than obsolete pixel/index',async()=>{
 const cards=mk(5);let clicks=0;const read=async()=>{const a=[...cards];if(clicks%2)a.reverse();return a.map((c,index)=>({...c,index,slot:`scroll:${index*100+clicks}:10`}));};
 const r=await identifyPage({...fixed,expected:5,read,activate:async(c,before)=>{clicks++;const target=relocateCard(c,before,await read(),5);assert.equal(target?.key,c.key);return c.key.match(/Puesto (\d+)/)![1];}});
 assert.equal(r.complete,true);assert.equal(r.ids.length,5);assert.equal(clicks,5);
});
test('ambiguous duplicate reorder and membership changes stop rather than inflate coverage',async()=>{
 const cards=mk(3);cards[2].key=cards[0].key;let clicks=0;
 const r=await identifyPage({...fixed,expected:3,read:async()=>clicks?[cards[0],cards[2],cards[1]]:cards,activate:async()=>{clicks++;return '100';}});
 assert.equal(r.complete,false);assert.equal(r.stopped,true);assert.equal(r.candidates,3);assert.equal(clicks,1);
});
test('contradictory explicit ID on a resolved occurrence invalidates completion',async()=>{
 const cards=mk(2);let clicks=0;const r=await identifyPage({...fixed,expected:2,read:async()=>clicks?[{...cards[0],jobRefs:['/jobs/view/999/']},cards[1]]:cards,activate:async()=>{clicks++;return '100';}});
 assert.equal(r.stopped,true);assert.equal(r.complete,false);assert.match(r.reason,/contradice/);
});
test('verified no-op permits one deferred retry, ambiguous or changed context never does',async()=>{
 const cards=mk(3);const input={card:cards[1],rows:cards,priorId:'100',id:'100',pageTitle:'Puesto 0 | Empresa | LinkedIn',detailTitles:['Puesto 0'],contextValid:true};
 assert.equal(recoverableNoop(input),true);
 for(const x of [{id:'101'},{contextValid:false},{detailTitles:[]},{pageTitle:'Puesto 0 | Otra empresa | LinkedIn'},{card:cards[0]},{rows:[...cards,{...cards[0],index:3}]}])assert.equal(recoverableNoop({...input,...x}),false);
 const calls:number[]=[];const r=await identifyPage({...fixed,expected:3,read:async()=>cards,activate:async c=>{calls.push(c.index);return c.index===1&&calls.filter(i=>i===1).length===1?{skip:'clic sin cambio; panel anterior confirmado'}:String(100+c.index);}});
 assert.deepEqual(calls,[0,1,2,1]);assert.equal(r.complete,true);
});
test('same pixel does not confirm the wrong twin when stable ordinal contradicts it',()=>{
 const cards=mk(3,true);const card=cards[0];const after=cards.map((c,i)=>({...c,slot:i===1?card.slot:c.slot,key:i===1?'Seleccionado, '+c.key:c.key}));
 assert.equal(confirmationEvidence({card,before:cards,after,priorId:'1',id:'2',pageTitle:'Mismo puesto | Empresa | LinkedIn',detailTitles:['Mismo puesto'],contextValid:true}).confirmed,false);
});
