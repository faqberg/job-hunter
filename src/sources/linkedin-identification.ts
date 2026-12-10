import {cardIdentity,isSelectedCard,cleanCardTitle,selectionEvidence,jobTabParts,type CardCandidate} from './linkedin-cards.ts';

// A slot is a position in one rendered results page, NOT a job identity.
// Never reuse slots across pages or use title/company to suppress a different slot.
export function cardSlot(card:CardCandidate){return JSON.stringify([card.slot??`index:${card.index}`,cardIdentity(card)]);}
// A click can change the card's geometry, verification badge or accessible
// label. Position is useful to locate a card before clicking, not as the sole
// proof that the detail pane corresponds to it afterwards.
const norm=(s:string)=>s.normalize('NFKC').replace(/\s*\|\s*/g,' | ').replace(/\s+/g,' ').trim().toLowerCase();
const title=(c:CardCandidate)=>norm(cleanCardTitle(c.key.split('\n')[0]));
const signature=(c:CardCandidate)=>JSON.stringify([title(c),norm(c.company||'')]);
function paneEvidence(card:CardCandidate,id:string|null,pageTitle:string,detailTitles:string[]){
 const tab=jobTabParts(pageTitle,cleanCardTitle(card.key.split('\n')[0]));
 const companyMatches=!!card.company&&!!tab&&norm(tab.company)===norm(card.company);
 const companyConflict=!!card.company&&!!tab&&norm(tab.company)!==norm(card.company);
 const paneTitleMatches=detailTitles.some(t=>norm(cleanCardTitle(t))===title(card));
 const titleValid=selectionEvidence(cleanCardTitle(card.key.split('\n')[0]),id,pageTitle,detailTitles);
 return {titleValid,companyMatches,companyConflict,paneTitleMatches};
}
// For an already selected card, a stale label must not attach the current ID
// to a different employer or an ambiguous title/employer pair.
export function currentSelectionEvidence(card:CardCandidate,rows:CardCandidate[],id:string|null,pageTitle:string,detailTitles:string[]){
 const selected=rows.filter(isSelectedCard);
 const e=paneEvidence(card,id,pageTitle,detailTitles);
 return !!id&&/^\d+$/.test(id)&&selected.length===1&&signature(selected[0])===signature(card)&&rows.filter(c=>signature(c)===signature(card)).length===1&&e.titleValid&&e.paneTitleMatches&&e.companyMatches;
}
export function confirmationEvidence(input:{card:CardCandidate;before:CardCandidate[];after:CardCandidate[];priorId:string|null;id:string|null;pageTitle:string;detailTitles:string[];contextValid:boolean;clickVerified?:boolean}){
 const {card,before,after,priorId,id,pageTitle,detailTitles,contextValid,clickVerified}=input;
 const same=(c:CardCandidate)=>signature(c)===signature(card);
 const selected=after.filter(isSelectedCard),previousSelected=before.filter(isSelectedCard);
 const beforeMatches=before.filter(same),afterMatches=after.filter(same);
 const stableOrder=before.length===after.length&&before.every((c,i)=>signature(c)===signature(after[i]));
 const targetOrdinal=before.findIndex(c=>c.index===card.index&&same(c));
 const selectedOrdinal=selected.length===1?after.indexOf(selected[0]):-1;
 const sameSlot=selected.length===1&&cardSlot(selected[0])===cardSlot(card);
 const sameOrdinal=stableOrder&&targetOrdinal>=0&&selectedOrdinal===targetOrdinal;
 const uniqueIdentity=beforeMatches.length===1&&afterMatches.length===1;
 const {titleValid,companyConflict,companyMatches,paneTitleMatches}=paneEvidence(card,id,pageTitle,detailTitles);
 const changed=!!id&&/^\d+$/.test(id)&&id!==priorId;
 const selectedMatches=selected.length===1&&same(selected[0])&&(uniqueIdentity||(stableOrder?sameOrdinal:sameSlot));
 // A label may remain on the previously selected row even after the URL and
 // actual right pane update. Treat it as stale only if it is demonstrably the
 // old label, not a new contradictory selection or multiple selected rows.
 const staleLabel=previousSelected.length===1&&selected.length===1&&!same(selected[0])&&signature(previousSelected[0])===signature(selected[0])&&(cardSlot(previousSelected[0])===cardSlot(selected[0])||stableOrder&&before.indexOf(previousSelected[0])===selectedOrdinal||before.filter(c=>signature(c)===signature(selected[0])).length===1&&after.filter(c=>signature(c)===signature(selected[0])).length===1);
 const strongTransition=changed&&!!priorId&&/^\d+$/.test(priorId)&&uniqueIdentity&&paneTitleMatches&&companyMatches;
 const noLabelEvidence=selected.length===0&&strongTransition;
 const staleLabelEvidence=staleLabel&&strongTransition;
 // A click must change the ID. The already-selected case is checked separately
 // before clicking; a stale label alone cannot establish an unchanged ID.
 // With a verified physical click, a frozen label is not an identity source.
 // For indistinguishable twins, require unchanged ordered membership as well.
 // A newly moved contradictory label remains a conflict; multiple labels do not
 // prove a selection. Do not relax the legacy path without actual click proof.
 const unchangedLabel=previousSelected.length===1&&selected.length===1&&(
  stableOrder?before.indexOf(previousSelected[0])===selectedOrdinal:
  signature(previousSelected[0])===signature(selected[0])&&before.filter(c=>signature(c)===signature(selected[0])).length===1&&after.filter(c=>signature(c)===signature(selected[0])).length===1);
 const clickAssociation=clickVerified===true&&targetOrdinal>=0&&(priorId===null||/^\d+$/.test(priorId))&&changed&&paneTitleMatches&&companyMatches&&
  (uniqueIdentity||stableOrder)&&(selectedMatches||selected.length===0||unchangedLabel);
 const confirmed=contextValid&&titleValid&&!companyConflict&&changed&&(clickVerified===undefined?(selectedMatches||noLabelEvidence||staleLabelEvidence):clickAssociation);
 const method=confirmed?(clickVerified===true?'verified-click':selectedMatches?'selected-card':staleLabelEvidence?'stale-label':'no-label'):null;
 return {confirmed,method,clickVerified,clickAssociation,unchangedLabel,contextValid,titleValid,paneTitleMatches,changed,companyConflict,companyMatches,selectedMatches,noLabelEvidence,staleLabel,staleLabelEvidence,sameSlot,sameOrdinal,uniqueIdentity,selectedCount:selected.length,selected: selected.map(c=>({index:c.index,slot:c.slot,title:cleanCardTitle(c.key.split('\n')[0]),company:c.company}))};
}
// A complete mounted list has a page-local logical identity, independent of
// geometry. Occurrences remain separate even when title and employer match.
// If indistinguishable duplicates reorder, do not guess which was clicked.
function occurrenceKeys(cards:CardCandidate[]){
 const counts=new Map<string,number>();
 return cards.map(c=>{const sig=signature(c),n=(counts.get(sig)||0)+1;counts.set(sig,n);return JSON.stringify(['page-occurrence',sig,n]);});
}
function sameMembership(a:string[],b:string[]){if(a.length!==b.length)return false;const sorted=[...b].sort();return [...a].sort().every((k,i)=>k===sorted[i]);}
function stableMembership(before:CardCandidate[],after:CardCandidate[]){
 const a=before.map(signature),b=after.map(signature);
 if(!sameMembership(a,b))return false;
 if(a.every((k,i)=>k===b[i]))return true;
 // Reordering is safe for unique rows only; do not remap identical twins.
 return new Set(a).size===a.length;
}
export function relocateCard(card:CardCandidate,before:CardCandidate[],after:CardCandidate[],expected:number|null){
 if(expected!==null&&before.length===expected&&after.length===expected){
  if(!stableMembership(before,after))return null;
  const i=before.findIndex(c=>c.index===card.index&&signature(c)===signature(card));
  if(i<0)return null;
  const key=occurrenceKeys(before)[i],j=occurrenceKeys(after).indexOf(key);
  return j>=0?after[j]:null;
 }
 const exact=after.filter(c=>cardSlot(c)===cardSlot(card));
 return exact.length===1?exact[0]:null;
}
// A no-op click is recoverable only when the same prior ID and an independently
// verified, different pane remain visible in the same search context.
export function recoverableNoop(input:{card:CardCandidate;rows:CardCandidate[];priorId:string|null;id:string|null;pageTitle:string;detailTitles:string[];contextValid:boolean}){
 const {card,rows,priorId,id,pageTitle,detailTitles,contextValid}=input;
 if(!contextValid||!id||!/^\d+$/.test(id)||id!==priorId)return false;
 const matches=rows.filter(c=>{const e=paneEvidence(c,id,pageTitle,detailTitles);return e.paneTitleMatches&&e.companyMatches&&!e.companyConflict;});
 return matches.length===1&&signature(matches[0])!==signature(card);
}
// A coherent pane after a verified click permits continuing the page without
// assigning an ID to the failed occurrence. It does not establish identity.
export function recoverablePane(input:{before:CardCandidate[];after:CardCandidate[];id:string|null;pageTitle:string;detailTitles:string[];contextValid:boolean;clickVerified:boolean}){
 const {before,after,id,pageTitle,detailTitles,contextValid,clickVerified}=input;
 if(!clickVerified||!contextValid||!id||!/^\d+$/.test(id)||!stableMembership(before,after))return false;
 const matches=after.filter(c=>{const e=paneEvidence(c,id,pageTitle,detailTitles);return e.paneTitleMatches&&e.companyMatches&&!e.companyConflict;});
 return matches.length>0&&new Set(matches.map(signature)).size===1;
}
export type CardResolution={slot:string;title:string;company?:string;status:'identified'|'excluded'|'unresolved';id?:string;reason?:string};
type ScrollState={scrollable:boolean;atEnd:boolean;moved:boolean;position?:number};
export async function identifyPage(opts:{read:()=>Promise<CardCandidate[]>;scroll:(action:'reset'|'advance'|'inspect')=>Promise<ScrollState>;wait:()=>Promise<void>;guard:()=>void;parse:(href:string)=>string|null;exclude:(card:CardCandidate)=>boolean;selectedId:(card:CardCandidate)=>Promise<string|null>;activate:(card:CardCandidate,visible:CardCandidate[])=>Promise<string|null|{skip:string}>;priority?:(card:CardCandidate)=>number;known?:string[];expected:number|null;maxSteps?:number;maxActions?:number;checkpoint?:(r:any)=>void}){
 const ids=new Set(opts.known||[]),rows=new Map<string,CardResolution>();let attempts=0,steps=0,end=false,stopped=false,reason='';
 const maxSteps=opts.maxSteps??80,maxActions=opts.maxActions??Math.max(100,(opts.expected??25)*4);
 let mode:'full'|'window'|null=null;
 const snapshot=()=>{const cards=[...rows.values()];const identified=cards.filter(c=>c.status==='identified').length,excluded=cards.filter(c=>c.status==='excluded').length,unresolved=cards.length-identified-excluded;const missing=opts.expected===null?null:Math.max(0,opts.expected-cards.length);return {identityMode:mode==='full'?'page-occurrence':'window-position',ids:[...ids],attempts,candidates:cards.length,steps,end,stopped,reason,expected:opts.expected,identified,excluded,unresolved,missing,complete:end&&!stopped&&unresolved===0&&opts.expected!==null&&cards.length===opts.expected,cards,failures:cards.filter(c=>c.status==='unresolved').map(c=>c.reason||'sin identificar')};};
 const save=()=>opts.checkpoint?.(snapshot());
 let baseline:CardCandidate[]|null=null;
 const put=(card:CardCandidate,slot:string,status:CardResolution['status'],id?:string,why?:string)=>{rows.set(slot,{slot,title:card.key.split('\n')[0],company:card.company,status,id,reason:why});if(id&&status==='identified')ids.add(id);save();};
 opts.guard();await opts.scroll('reset');await opts.wait();opts.guard();
 let stableEnd=0,sweeps=1;
 while(steps<maxSteps&&!stopped){
  steps++;opts.guard();const before=rows.size;
  // Re-read after every click. A virtualized list may recycle DOM nodes.
  for(;;){
   opts.guard();let visible=await opts.read();opts.guard();
   if(mode===null&&visible.length){mode=opts.expected!==null&&visible.length===opts.expected?'full':'window';if(mode==='full')baseline=visible;}
   if(mode==='full'&&baseline&&!stableMembership(baseline,visible)){
    // A transient render is not a new list. Wait for it to settle, without clicks.
    for(let n=0;n<2&&!stableMembership(baseline,visible);n++){await opts.wait();opts.guard();visible=await opts.read();opts.guard();}
    if(!stableMembership(baseline,visible)){stopped=true;reason='listado cambió de composición u orden ambiguo; cobertura parcial';break;}
   }
   const keys=mode==='full'?occurrenceKeys(visible):visible.map(cardSlot);
   const keyFor=new Map(visible.map((card,i)=>[card,keys[i]]));
   // A newly visible explicit ID that contradicts a prior resolution is evidence
   // of replacement, not a new occurrence to silently count as covered.
   if(visible.some(c=>{const row=rows.get(keyFor.get(c)!);const refs=[...new Set((c.jobRefs||[]).map(opts.parse).filter(Boolean))];return row?.id&&refs.length===1&&refs[0]!==row.id;})){stopped=true;reason='ID visible contradice una resolución anterior; cobertura parcial';break;}
   const sizeBeforeRead=rows.size;
   for(const card of visible){const key=keyFor.get(card)!;if(!rows.has(key))rows.set(key,{slot:key,title:card.key.split('\n')[0],company:card.company,status:'unresolved',reason:'pendiente de revisión'});}
   if(rows.size!==sizeBeforeRead)save();
   const todo=visible.filter(c=>rows.get(keyFor.get(c)!)?.reason==='pendiente de revisión');
   if(opts.priority)todo.sort((a,b)=>opts.priority!(a)-opts.priority!(b));
   // Process only currently accessible cards; other mounted rows are recorded and
   // revisited when their scroll window is reached. Explicit IDs need no click.
   let next:CardCandidate|undefined;
   for(const card of todo){
    const refs=[...new Set((card.jobRefs||[]).map(opts.parse).filter((x):x is string=>!!x))];
    if(opts.exclude(card)){put(card,keyFor.get(card)!,'excluded',refs.length===1?refs[0]:undefined,'empresa excluida');continue;}
    if(refs.length===1){put(card,keyFor.get(card)!,'identified',refs[0],'ID visible en tarjeta');continue;}
    if(isSelectedCard(card)&&visible.filter(isSelectedCard).length===1){const id=await opts.selectedId(card);opts.guard();if(id&&![...rows.values()].some(r=>r.status==='identified'&&r.id===id&&r.slot!==keyFor.get(card)!)){put(card,keyFor.get(card)!,'identified',id,'selección visible confirmada');continue;}}
    if(card.inView!==false&&!next)next=card;
   }
   if(!next)break;
   if(attempts>=maxActions){stopped=true;reason='límite de seguridad por página; revisión incompleta';break;}
   attempts++;const result=await opts.activate(next,visible);opts.guard();
   if(typeof result==='string'&&result){
    // A repeated ID from a click is not evidence that two distinct occurrences
    // represent the same job. Only explicit rendered references can establish
    // that duplicate. Defer this occurrence, preserve the previously proven ID.
    const owner=[...rows.values()].find(r=>r.status==='identified'&&r.id===result&&r.slot!==keyFor.get(next)!);
    if(owner)put(next,keyFor.get(next)!,'unresolved',undefined,'ID ya asociado a otra tarjeta; reintento diferido');
    else put(next,keyFor.get(next)!,'identified',result,'selección confirmada');
   }
   else if(result&&typeof result==='object'){put(next,keyFor.get(next)!,'unresolved',undefined,result.skip);}
   else{put(next,keyFor.get(next)!,'unresolved',undefined,'selección no confirmada');stopped=true;reason='estado de selección incierto; no se realizan más clics en esta página';break;}
  }
  if(stopped)break;
  const state=await opts.scroll('inspect');opts.guard();
  if(!state.scrollable||state.atEnd){if(rows.size===before)stableEnd++;else stableEnd=0;if(stableEnd>=2){
   // One additional ordinary scroll sweep for missing rows, safe pre-click
   // failures or verified no-op clicks. Never retry an uncertain click or access restriction.
   const incomplete=[...rows.values()].some(r=>r.status==='unresolved')||opts.expected!==null&&rows.size<opts.expected;
   if(incomplete&&sweeps===1){sweeps++;for(const r of rows.values())if(r.status==='unresolved')r.reason='pendiente de revisión';stableEnd=0;opts.guard();await opts.scroll('reset');await opts.wait();continue;}
   end=true;break;}await opts.wait();continue;}
  stableEnd=0;const moved=await opts.scroll('advance');opts.guard();if(!moved.moved){stopped=true;reason='contenedor no avanzó';break;}await opts.wait();
 }
 if(!end&&!stopped){stopped=true;reason='límite de pasos de seguridad; revisión incompleta';}
 for(const r of rows.values())if(r.reason==='pendiente de revisión')r.reason='tarjeta observada sin selección confirmada';
 const result=snapshot();save();return result;
}
