import {recommendationLabel,recommendation,exploratoryNote,analysisWarning} from './recommendation.ts';
import {atomicJson} from './atomic-json.ts';
import {prefilter} from './filter.ts';
import {loadLocalJobs} from './replay-local.ts';
import {excludedCompany} from './excluded-companies.ts';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {config,env} from './config.ts';
import {normalize,type Job} from './model.ts';
import {fresh} from './filter.ts';
import {Store,lock} from './store.ts';
import {telegram} from './telegram.ts';
import {sleep,errorText} from './util.ts';

type Saved={id:string;title:string;company:string;url:string;score:number;spanish:boolean;resumen:string;recommended:boolean;eligible?:boolean;publishedAt?:string|null;recentSearchAt?:string|null;area?:string;strengths?:string[];gaps?:string[];category?:string;potential?:string;potentialReason?:string;potentialEvidence?:string;restriction?:string;evidence?:string;location?:string;modality?:string};
export function savedRecommendations(report:any):Saved[]{
 const partial=report?.schemaVersion===4&&report.batchFinished===true&&report.complete===false&&report.failedJob===null&&Array.isArray(report.failedOffers)&&report.failedOffers.length>0&&report.failedOffers.every((f:any)=>f&&typeof f.id==='string'&&/^\d+$/.test(f.id)&&typeof f.error==='string'&&f.error.trim())&&new Set(report.failedOffers.map((f:any)=>f.id)).size===report.failedOffers.length&&Array.isArray(report.results)&&!report.results.some((r:any)=>report.failedOffers.some((f:any)=>f.id===r?.id));
 if(!report||(report.complete!==true&&!partial)||report.error!==null||!Array.isArray(report.results)||!Number.isFinite(Date.parse(report.at))||report.evaluated!==report.results.length)throw new Error('groq-replay.json incompleto o inválido. No se enviará nada.');
 const ids=new Set<string>();
 for(const r of report.results){
  if(!r||typeof r.id!=='string'||!/^\d+$/.test(r.id)||r.url!==`https://www.linkedin.com/jobs/view/${r.id}/`||ids.has(r.id)||typeof r.title!=='string'||!r.title.trim()||typeof r.company!=='string'||!r.company.trim()||!Number.isInteger(r.score)||r.score<0||r.score>100||typeof r.spanish!=='boolean'||typeof r.recommended!=='boolean'||typeof r.resumen!=='string'||!r.resumen.trim()||(r.recommended&&(!r.spanish||r.eligible===false||(report.schemaVersion>=2&&r.eligible!==true))))throw new Error('Oferta inválida o duplicada en groq-replay.json. No se enviará nada.');
  if(report.schemaVersion===3&&(r.recommended!==(r.category==='compatible'||r.category==='exploratory')||!['compatible','exploratory','none'].includes(r.category)||(r.category==='exploratory'&&(r.score<40||r.score>=60||r.potential!=='high'||typeof r.potentialReason!=='string'||!r.potentialReason.trim()||typeof r.potentialEvidence!=='string'||r.potentialEvidence.trim().length<12))))throw new Error('Categoría de recomendación inválida. No se enviará nada.');
  ids.add(r.id);
 }
 const selected=report.results.filter((r:Saved)=>r.recommended);
 if(report.schemaVersion===4)for(const r of report.results){if(!['compatible','exploratory','none'].includes(r.category)||r.recommended!==(r.category!=='none')||(r.category==='exploratory'&&(r.score<40||r.score>=60)))throw new Error('Categoría de recomendación inválida. No se enviará nada.');}
 if((report.schemaVersion===3||report.schemaVersion===4)&&(report.compatible!==selected.filter((r:Saved)=>r.category==='compatible').length||report.exploratory!==selected.filter((r:Saved)=>r.category==='exploratory').length))throw new Error('Totales de categorías inconsistentes. No se enviará nada.');
 if(selected.length!==report.recommended)throw new Error('Cantidad de recomendaciones inconsistente. No se enviará nada.');
 return selected.sort((a:Saved,b:Saved)=>b.score-a.score);
}
export function replayMessage(r:Saved,at:string){
 const text=[recommendationLabel(r.category),`🎯 ${r.title}`,`Empresa: ${r.company}`,'Fuente: LinkedIn',`Compatibilidad estimada: ${r.score}/100`,r.category==='exploratory'?exploratoryNote():'',r.category==='exploratory'&&r.potentialReason?`Potencial según IA (informativo): ${r.potentialReason}`:'',`Análisis IA (orientativo): ${r.resumen}`,analysisWarning(r),r.area?`Área: ${r.area}`:'',r.strengths?.length?`Fortalezas: ${r.strengths.join('; ')}`:'',r.gaps?.length?`Brechas: ${r.gaps.join('; ')}`:'',`Evaluación guardada: ${new Date(at).toISOString().slice(0,16).replace('T',' ')} UTC`,'Reenvío de evaluación guardada; vigencia no comprobada.',`🔗 ${r.url}`].filter(Boolean).join('\n');
 if(text.length>4096)throw new Error('Mensaje guardado supera el límite de Telegram. No se truncará el análisis.');
 return text;
}
export async function sendReplay(report:any,store:Pick<Store,'seen'|'mark'>,send:(r:Saved,text:string)=>Promise<void>,limit:number,preview=false,log:(s:string)=>void=console.log,resend=false,excludedCompanies:string[]=[]){
 const rows=savedRecommendations(report).filter(r=>{if(report.schemaVersion>=2){const j=normalize({source:'LinkedIn',id:r.id,title:r.title,company:r.company,url:r.url,publishedAt:r.publishedAt,recentSearchAt:r.recentSearchAt??undefined})!;if(!fresh(j)){log(`[Telegram replay] Fuera de las últimas 24 h: ${r.id} | ${r.title}`);return false;}}if(!excludedCompany(r.company,excludedCompanies))return true;log(`[Telegram replay] Empresa excluida: ${r.company} | ${r.title}`);return false;}).map(r=>({r,text:replayMessage(r,report.at),j:normalize({source:'LinkedIn',id:r.id,title:r.title,company:r.company,url:r.url})!}));
 if(!Number.isInteger(limit)||limit<1)throw new Error('Límite inválido');
 let sent=0,skipped=0,pending=0;
 for(const {r,text,j} of rows){
  if(report.schemaVersion>=2&&!fresh({...j,publishedAt:r.publishedAt??null,recentSearchAt:r.recentSearchAt??undefined})){log(`[Telegram replay] Oferta vencida: ${r.id}`);continue;}
  if(!resend&&store.seen(j)){skipped++;log(`[Telegram replay] Ya notificada: ${r.id} | ${r.title}`);continue;}
  if(sent>=limit){pending++;continue;}
  if(preview)log(text+'\n');
  else{await send(r,text);store.mark(j);log(`[Telegram replay] Enviada: ${r.id} | ${r.score}/100 | ${r.title}`);}
  sent++;
 }
 return {recommended:rows.length,sent,skipped,pending,preview};
}
// Reuse validated scores, eligibility and language, never alter the original report or dates.
export function reclassifyReport(report:any,c:any,jobs:Job[]=[],now=Date.now()){
 savedRecommendations(report);
 if(![2,3,4].includes(report.schemaVersion))throw new Error('Se requiere un informe completo con elegibilidad y fechas (schema 2 o posterior).');
 const byId=new Map(jobs.map(j=>[j.id,j]));
 const results=report.results.map((r:Saved)=>{
  // Retain the original assessment dates; a local description cannot renew freshness.
  const local=byId.get(r.id);
  const j=normalize({source:'LinkedIn',id:r.id,title:r.title,company:r.company,url:r.url,location:r.location,modality:r.modality,publishedAt:r.publishedAt,recentSearchAt:r.recentSearchAt??undefined,description:local?.description||''})!;
  const gate=prefilter(j,c,now);
  const category=gate.accepted?recommendation(r,j,c):'none';
  return {...r,category,recommended:category!=='none',reason:!gate.accepted?gate.reason:!r.spanish?'idioma rechazado':r.eligible!==true?'restricción de elegibilidad':category==='exploratory'?'oportunidad exploratoria':category==='compatible'?'recomendada':'compatibilidad insuficiente'};
 });
 const compatible=results.filter((r:any)=>r.category==='compatible').length,exploratory=results.filter((r:any)=>r.category==='exploratory').length;
 return {...report,schemaVersion:4,reclassifiedAt:new Date(now).toISOString(),decisionPolicy:'score-v1.2.31',compatible,exploratory,recommended:compatible+exploratory,results};
}
async function main(){
 const args=process.argv.slice(2);if(args.some(x=>x!=='--preview'&&x!=='--resend'&&x!=='--reclassify'))throw new Error('Uso: npm run telegram:replay [-- --preview] [--resend] [--reclassify]');
 const preview=args.includes('--preview'),resend=args.includes('--resend'),dir=env.DATA_DIR||'./data',token=env.TELEGRAM_BOT_TOKEN||'',chat=env.TELEGRAM_CHAT_ID||'';
 if(!preview&&(!token||!chat))throw new Error('Configurá TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID en .env');
 const release=lock(dir);
 try{
  let report=JSON.parse(readFileSync(join(dir,'groq-replay.json'),'utf8').replace(/^\uFEFF/,''));
  const c=config();const store=new Store(dir);
  if(args.includes('--reclassify')){report=reclassifyReport(report,c,loadLocalJobs(dir).jobs);atomicJson(join(dir,'groq-replay-reclassified.json'),report,{pretty:true});console.log(`[Telegram replay] Reclasificadas: ${report.recommended} (${report.compatible} compatibles, ${report.exploratory} exploratorias). Puntuaciones originales intactas.`);}
  console.log('[Telegram replay] Sin Groq, LinkedIn ni otras fuentes. Se reutilizan decisiones guardadas.');
  if(resend)console.log('[Telegram replay] Reenvío explícito: se incluyen ofertas ya notificadas. No se borra el historial.');
  const result=await sendReplay(report,store,async(r,text)=>{await telegram(token,'sendMessage',{chat_id:chat,text,link_preview_options:{is_disabled:true},reply_markup:{inline_keyboard:[[{text:'Ver oferta',url:r.url}]]}});await sleep(1100);},c.maxNotificationsPerRun,preview,console.log,resend,c.excludedCompanies);
  console.log(`[Telegram replay] ${preview?'Vista previa':'Enviadas'}: ${result.sent}; ya notificadas: ${result.skipped}; pendientes por límite: ${result.pending}; llamadas a Groq: 0.`);
 }finally{release();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error(errorText(e));process.exitCode=1;});
