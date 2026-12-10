import {armCardClick,cardClickPoint,cardIdentity,cardSnapshot,cleanCardTitle,detailTitleSnapshot,isSelectedCard,jobTabParts,type CardCandidate,type CardClickProof} from './linkedin-cards.ts';
import {confirmationEvidence,relocateCard,recoverablePane} from './linkedin-identification.ts';

// One ordinary UI click, verified at the actual event target. All access checks
// and waits are supplied by the caller; this module never issues a network call.
export async function activateFullCard(opts:{page:any;selector:string;card:CardCandidate;observed:CardCandidate[];expected:number|null;guard:()=>void;check:()=>Promise<void>;take:()=>boolean;wait:(ms:number)=>Promise<void>;delayMs:number;idFromUrl:(url:string)=>string|null;context:(url:string,id?:string)=>boolean;exclude:(card:CardCandidate)=>boolean;isBlocked:(e:unknown)=>boolean;record:any}):Promise<string|null|{skip:string}>{
 const {page:p,selector,card,observed,expected,guard,check,take,wait,delayMs,idFromUrl,context,exclude,isBlocked,record}=opts;
 const skip=(reason:string)=>{record.reason=reason;return {skip:reason};};
 const stop=(reason:string)=>{record.reason=reason;return null;};
 const read=async():Promise<CardCandidate[]>=>{guard();const rows=await p.evaluate(cardSnapshot,selector);guard();return rows;};
 guard();const current=await read();const exact=relocateCard(card,observed,current,expected);
 if(!exact)return skip('tarjeta ya no localizada de forma única (sin clic)');
 if(exclude(exact))return skip('empresa excluida (sin clic)');
 const rawTitle=exact.key.split('\n')[0],title=cleanCardTitle(rawTitle);
 Object.assign(record,{expectedTitle:title,rawTitle,wasSelected:isSelectedCard(exact),method:'click en superficie de tarjeta',beforeId:null,afterId:null,pageTitle:'',detailTitles:[],confirmed:false});
 let clickStarted=false,clickVerified=false,clickRows=current,clickedCard=exact,prior:string|null=null;
 try{
  const handle=await p.locator(selector).nth(exact.index).elementHandle({timeout:3000});
  if(!handle)return skip('tarjeta no disponible (sin clic)');
  try{
   await handle.scrollIntoViewIfNeeded({timeout:3000});guard();
   const key=await handle.evaluate((el:HTMLElement)=>(el.innerText||'').split(/\n+/).map(s=>s.trim()).filter(Boolean).slice(0,3).join('\n'));
   clickRows=await read();const refreshed=relocateCard(exact,current,clickRows,expected);
   if(!refreshed||refreshed.index!==exact.index||cardIdentity({index:0,key})!==cardIdentity(exact))return skip('identidad de tarjeta cambió (sin clic)');
   clickedCard=refreshed;
   const point=await handle.evaluate(cardClickPoint,[rawTitle,title]);
   await check();guard();if(!point)return skip('sin superficie segura de tarjeta (sin clic)');
   const url=p.url();prior=idFromUrl(url);record.beforeId=prior;
   if(!context(url,prior||undefined))return stop('contexto previo al clic no confirmado');
   const proofHandle=await handle.evaluateHandle(armCardClick,{selector,index:clickedCard.index,key:clickedCard.key,url});
   try{
    guard();if(!take())return skip('presupuesto de navegación');
    clickStarted=true;await handle.click({position:point,timeout:5000});
   }finally{
    try{const proof:CardClickProof=await proofHandle.evaluate((state:any)=>state.finish());record.clickProof=proof;clickVerified=proof.count===1&&proof.trusted&&proof.matched&&proof.url===url;}
    finally{await proofHandle.dispose();}
   }
  }finally{await handle.dispose();}
 }catch(e){guard();if(isBlocked(e))throw e;record.clickError=e instanceof Error?e.message.slice(0,500):String(e).slice(0,500);if(!clickVerified){if(clickStarted)return stop('clic no completado o estado incierto');return skip('tarjeta no disponible antes del clic');}}
 if(!clickVerified)return stop('clic físico no verificado');
 await wait(Math.max(1200,delayMs));guard();
 let stableId:string|null=null,lastRows:CardCandidate[]=[];
 for(let attempt=0;attempt<5;attempt++){
  await check();guard();record.afterId=idFromUrl(p.url());record.pageTitle=await p.title();record.detailTitles=await p.evaluate(detailTitleSnapshot,title);lastRows=await read();
  const contextValid=!!record.afterId&&context(p.url(),record.afterId)&&idFromUrl(p.url())===record.afterId;
  const evidence=confirmationEvidence({card:clickedCard,before:clickRows,after:lastRows,priorId:prior,id:record.afterId,pageTitle:record.pageTitle,detailTitles:record.detailTitles,contextValid,clickVerified});
  record.confirmation=evidence;record.afterUrl=p.url();
  if(evidence.confirmed&&stableId===record.afterId){record.confirmed=true;return record.afterId;}
  stableId=evidence.confirmed?record.afterId:null;
  if(attempt<4)await wait(500);
 }
 const contextValid=!!record.afterId&&context(p.url(),record.afterId)&&idFromUrl(p.url())===record.afterId;
 if(!contextValid)return stop('contexto de búsqueda no confirmado');
 // A different coherent pane can be a no-op or a delayed update. Re-read its
 // actual title instead of assuming the failed target's title is the only one.
 const candidates=[...new Set(lastRows.map(c=>cleanCardTitle(c.key.split('\n')[0])).filter(t=>jobTabParts(record.pageTitle,t)))];
 let paneTitles=record.detailTitles;
 if(candidates.length===1&&candidates[0]!==title)paneTitles=await p.evaluate(detailTitleSnapshot,candidates[0]);
 await check();guard();
 if(recoverablePane({before:clickRows,after:lastRows,id:record.afterId,pageTitle:record.pageTitle,detailTitles:paneTitles,contextValid:context(p.url(),record.afterId)&&idFromUrl(p.url())===record.afterId,clickVerified}))return skip('selección no atribuible; panel y listado coherentes; reintento diferido');
 return stop(record.confirmation?.companyConflict?'empresa del detalle no coincide':record.confirmation?.titleValid?'título confirmado; asociación de tarjeta no confirmada':'ID o panel no confirmado');
}
