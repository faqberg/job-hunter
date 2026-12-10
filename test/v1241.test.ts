import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {confirmationEvidence,identifyPage,recoverablePane} from '../src/sources/linkedin-identification.ts';
import {cleanCardTitle,type CardCandidate} from '../src/sources/linkedin-cards.ts';
import {jobId} from '../src/sources/linkedin-browser.ts';
const fixtures=JSON.parse(readFileSync(new URL('./fixtures-v1241-duplicates.json',import.meta.url),'utf8')) as {query:string;cards:(CardCandidate&{status:string;id:string|null})[];failedIndex:number;failure:any}[];
const fixed={scroll:async()=>({scrollable:false,atEnd:true,moved:false}),wait:async()=>{},guard:()=>{},parse:jobId,exclude:()=>false,selectedId:async()=>null};
for(const f of fixtures){
 test(`Dec 10 ${f.query}: real rejected ID becomes attributable only with verified click`,()=>{
  const {cards,failedIndex,failure}=f;const input={card:cards[failedIndex],before:cards,after:cards,priorId:failure.beforeId,id:failure.afterId,pageTitle:failure.pageTitle,detailTitles:failure.detailTitles,contextValid:true};
  assert.equal(confirmationEvidence(input).confirmed,false);assert.equal(confirmationEvidence({...input,clickVerified:false}).confirmed,false);
  const r=confirmationEvidence({...input,clickVerified:true});assert.equal(r.confirmed,true);assert.equal(r.uniqueIdentity,false);assert.equal(r.method,'verified-click');
  for(const patch of [{id:input.priorId},{id:null},{contextValid:false},{detailTitles:[]},{detailTitles:['Otro']},{pageTitle:'Otro | LinkedIn'},{pageTitle:`${failure.detailTitles[0]} | Otra empresa | LinkedIn`}])assert.equal(confirmationEvidence({...input,clickVerified:true,...patch}).confirmed,false);
 });
 test(`Dec 10 ${f.query}: simulated remaining IDs, all ${f.cards.length} occurrences accounted for`,async()=>{
  const {cards,failedIndex,failure}=f;let current=cards[0].id!;let clicks=0;const read=async()=>cards.map(c=>({...c,slot:`scroll:${c.index*115+8-clicks}:10`}));
  const r=await identifyPage({...fixed,read,expected:cards.length,exclude:c=>cards[c.index].status==='excluded',selectedId:async c=>c.index===0&&current===cards[0].id?current:null,activate:async(c,before)=>{
   clicks++;const priorId=current;current=c.index===failedIndex?failure.afterId:cards[c.index].id||String(8000000000+c.index);const title=cleanCardTitle(c.key.split('\n')[0]);
   const evidence=confirmationEvidence({card:c,before,after:await read(),priorId,id:current,pageTitle:`${title} | ${c.company} | LinkedIn`,detailTitles:[title],contextValid:true,clickVerified:true});return evidence.confirmed?current:null;
  }});assert.equal(r.complete,true);assert.equal(r.candidates,cards.length);assert.equal(r.identified,cards.filter(c=>c.status!=='excluded').length);assert.equal(r.unresolved,0);assert.equal(r.ids.length,r.identified);assert.equal(clicks,r.identified-1);
 });
}
const twin=(i:number,selected=false):CardCandidate=>({index:i,slot:`scroll:${i*100}:10`,key:`${selected?'Seleccionado, ':''}Puesto\nEmpresa\nCABA`,company:'Empresa'});
test('stale label on a twin does not veto a different verified occurrence; fresh contradictory label does',()=>{
 const before=[twin(0,true),twin(1),twin(2)],card=before[1];const input={card,before,after:before,priorId:'1',id:'2',pageTitle:'Puesto | Empresa | LinkedIn',detailTitles:['Puesto'],contextValid:true,clickVerified:true};
 assert.equal(confirmationEvidence(input).confirmed,true);assert.equal(confirmationEvidence({...input,after:[twin(0),twin(1),twin(2,true)]}).confirmed,false);assert.equal(confirmationEvidence({...input,after:[twin(0,true),twin(1),twin(2,true)]}).confirmed,false);
 assert.equal(confirmationEvidence({...input,priorId:null}).confirmed,true);
});
test('coherent pane allows defer even for twins, but never assigns ID or ignores lost context',()=>{
 const before=[twin(0,true),twin(1)],input={before,after:before,id:'1',pageTitle:'Puesto | Empresa | LinkedIn',detailTitles:['Puesto'],contextValid:true,clickVerified:true};
 assert.equal(recoverablePane(input),true);for(const p of [{contextValid:false},{clickVerified:false},{id:null},{detailTitles:[]},{after:[twin(0)]},{pageTitle:'Puesto | Otra empresa | LinkedIn'}])assert.equal(recoverablePane({...input,...p}),false);
});
test('same ID from two clicks is not double counted; deferred occurrence retried after other cards',async()=>{
 const cards=[twin(0),twin(1),twin(2)];const calls:number[]=[];
 const r=await identifyPage({...fixed,expected:3,read:async()=>cards,activate:async c=>{calls.push(c.index);return c.index===1&&calls.filter(i=>i===1).length===1?'100':String(100+c.index);}});
 assert.deepEqual(calls,[0,1,2,1]);assert.equal(r.complete,true);assert.deepEqual(r.ids,['100','102','101']);
});
test('permanently ambiguous repeated ID remains unresolved without blocking later cards',async()=>{
 const cards=[twin(0),twin(1),twin(2)];const r=await identifyPage({...fixed,expected:3,read:async()=>cards,activate:async c=>c.index===2?'102':'100'});
 assert.equal(r.complete,false);assert.equal(r.identified,2);assert.equal(r.unresolved,1);assert.equal(r.stopped,false);assert.deepEqual(r.ids,['100','102']);
});
