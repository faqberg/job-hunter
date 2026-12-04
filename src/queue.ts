import {existsSync,readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {atomicJson} from './atomic-json.ts';
import {prefilter} from './filter.ts';
import {normalize,type Job} from './model.ts';
import {type Assessment} from './ai.ts';
import {errorText} from './util.ts';
// Different IDs are kept even when titles/company match. Exact canonical URLs can deduplicate.
const identity=(j:Job)=>`${j.source}:${j.id}`;
export function mergePending(old:Job[],incoming:Job[]){
 const map=new Map<string,Job>(); const urls=new Map<string,string>();
 for(const j of [...old,...incoming]){
  const k=identity(j), previous=urls.get(j.url)||k;
  if(previous!==k&&map.has(previous))continue;
  const prior=map.get(k);
  if(prior&&prior.description.length>j.description.length){
   // Keep fuller evidence; never refresh publication date except from an observed new record.
   map.set(k,{...j,description:prior.description});
  }else map.set(k,j);
  urls.set(j.url,k);
 }
 return [...map.values()];
}
export class PendingQueue{
 file:string; jobs:Job[];
 constructor(dir:string){mkdirSync(dir,{recursive:true});this.file=join(dir,'pending-offers.json');const raw=existsSync(this.file)?JSON.parse(readFileSync(this.file,'utf8')):[];
 if(!Array.isArray(raw))throw new Error('pending-offers.json inválido');
 this.jobs=raw.map((j:any)=>{const n=normalize(j);if(!n)throw new Error('Oferta inválida en cola persistente');return n;});}
 save(jobs:Job[]){atomicJson(this.file,jobs);this.jobs=[...jobs];}
}
export type Gate=ReturnType<typeof prefilter>;
export async function processOffers(incoming:Job[],old:Job[],c:any,opts:{assess:(j:Job)=>Promise<Assessment>; seen:(j:Job)=>boolean; send:(j:Job,e:Gate,a:Assessment)=>Promise<void>; save:(j:Job[])=>void; preview?:boolean; evaluateSeen?:boolean; now?:()=>number; log?:(s:string)=>void; report?:(r:any)=>void}){
 const now=opts.now||Date.now, log=opts.log||console.log;
 const all=mergePending(old,incoming);const pending=new Map<string,Job>();
 const ranked:{j:Job;e:Gate;a:Assessment}[]=[];const results:any[]=[];const reasons:Record<string,number>={};
 const count=(r:string)=>{reasons[r]=(reasons[r]||0)+1;};
 const report={at:new Date(now()).toISOString(),collected:incoming.length,previousPending:old.length,unique:all.length,filters:reasons,evaluated:0,recommended:0,sent:0,pending:0,complete:false,error:null as string|null,results};
 const save=()=>{report.pending=pending.size;opts.save([...pending.values()]);opts.report?.(report);};
 const record=(j:Job,reason:string,a?:Assessment)=>{results.push({id:j.id,source:j.source,title:j.title,company:j.company,url:j.url,location:j.location,publishedAt:j.publishedAt,recentSearchAt:j.recentSearchAt,reason,...(a?{score:a.score,spanish:a.spanish,eligible:a.eligible,resumen:a.resumen}:{})});};
 for(const j of all){const e=prefilter(j,c,now());const reason=!e.accepted?e.reason:opts.seen(j)&&!opts.evaluateSeen?'ya notificada':null;if(reason){count(reason);record(j,reason);}else{count('pendiente de evaluación IA');pending.set(identity(j),j);}}
 // Old pending first, then incoming; no sorting by title/skills before IA.
 save();
 for(const j of [...pending.values()]){
  const e=prefilter(j,c,now());if(!e.accepted){record(j,e.reason);pending.delete(identity(j));save();continue;}
  let a:Assessment;try{a=await opts.assess(j);}catch(err){report.error=errorText(err);log(`[Groq] evaluación pausada; ofertas conservadas: ${report.error}`);break;}
  report.evaluated++;
  const reason=!a.spanish?'idioma rechazado por Groq':a.eligible!==true?'elegibilidad rechazada por Groq':a.score<c.minScore?'compatibilidad insuficiente según Groq':null;
  if(reason){record(j,reason,a);pending.delete(identity(j));}else{report.recommended++;record(j,'recomendada por Groq',a);ranked.push({j,e,a});}
  save();
 }
 ranked.sort((a,b)=>b.a.score-a.a.score||Date.parse(b.j.publishedAt||b.j.recentSearchAt||'1970-01-01')-Date.parse(a.j.publishedAt||a.j.recentSearchAt||'1970-01-01'));
 for(const {j,e,a} of ranked){
  if(!prefilter(j,c,now()).accepted||opts.seen(j)){pending.delete(identity(j));save();continue;}
  if(report.sent>=c.maxNotificationsPerRun&&!opts.preview)continue;
  try{await opts.send(j,{...e,score:a.score},a);}catch(err){report.error=errorText(err);log(`[Telegram] envío pausado; pendiente: ${report.error}`);break;}
  report.sent++;pending.delete(identity(j));save();
 }
 for(const j of pending.values())if(!results.some(r=>r.source===j.source&&r.id===j.id))record(j,"pendiente sin evaluar");
 report.complete=report.error===null;save();return report;
}
