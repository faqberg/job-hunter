import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {config,env} from './config.ts';
import {keys,type Job} from './model.ts';
import {prefilter as evaluate} from './filter.ts';
import {Groq,OfferAssessmentError,type Assessment} from './ai.ts';
import {lock} from './store.ts';
import {format} from './telegram.ts';
import {atomicJson} from './atomic-json.ts';
import {errorText} from './util.ts';
import {recommendation} from './recommendation.ts';
import {loadLocalJobs} from './replay-local.ts';
import {localExclusion,assessmentPriority} from './assessment-router.ts';

export {jobsFromAudit} from './replay-local.ts';
export async function replay(jobs:Job[],c:any,groq:{assess:(j:Job,c:any,force?:boolean)=>Promise<Assessment>},force=false,save:(report:any)=>void=()=>{},log:(...args:any[])=>void=console.log){
 const reasons:Record<string,number>={};
 const localExcluded:{id:string;title:string;company:string;reason:string}[]=[];
 const candidates=jobs.map(j=>({j,e:evaluate(j,c)})).filter(({j,e})=>{const local=e.accepted?localExclusion(j,c):null;const reason=local||e.reason;reasons[reason]=(reasons[reason]||0)+1;if(local)localExcluded.push({id:j.id,title:j.title,company:j.company,reason:local});return e.accepted&&!local;}).sort((a,b)=>assessmentPriority(b.j)-assessmentPriority(a.j)||Date.parse(b.j.publishedAt||'1970-01-01')-Date.parse(a.j.publishedAt||'1970-01-01'));
 const report={at:new Date().toISOString(),schemaVersion:4,force,total:jobs.length,filters:reasons,localExcluded,candidates:candidates.length,evaluated:0,duplicates:0,recommended:0,compatible:0,exploratory:0,complete:false,batchFinished:false,failedOffers:[] as {id:string;title:string;company:string;error:string}[],error:null as string|null,failedJob:null as {id:string;title:string;company:string}|null,results:[] as any[]};
 const batch=new Set<string>();
 log('Filtros:',reasons);
 save(report);
 try{
  for(const {j,e} of candidates){
   const ks=keys(j);if(ks.some(k=>batch.has(k))){report.duplicates++;continue;}
   // Recheck freshness before sending anything to the model; never renew dates.
   if(!evaluate(j,c).accepted)continue;
   report.failedJob={id:j.id,title:j.title,company:j.company};
   let a:Assessment;try{a=await groq.assess(j,c,force);}catch(err){if(!(err instanceof OfferAssessmentError))throw err;const error=errorText(err);report.failedOffers.push({...report.failedJob,error});report.failedJob=null;log(`[Groq] Oferta pendiente; continúa el replay: ${error}`);save(report);continue;}
   report.failedJob=null;
   ks.forEach(k=>batch.add(k));
   const category=evaluate(j,c).accepted?recommendation(a,j,c):'none';const recommended=category!=='none';
   report.evaluated++;if(recommended){report.recommended++;report[category as 'compatible'|'exploratory']++;}
   report.results.push({id:j.id,title:j.title,company:j.company,url:j.url,location:j.location,modality:j.modality,publishedAt:j.publishedAt,recentSearchAt:j.recentSearchAt??null,...a,category,recommended,reason:!a.spanish?'idioma rechazado':a.eligible!==true?'restricción de elegibilidad':recommended?(category==='exploratory'?'oportunidad exploratoria':'recomendada'):!evaluate(j,c).accepted?'fuera de vigencia':'compatibilidad insuficiente'});
   if(recommended)log('\n'+format(j,{...e,score:a.score,category,potentialReason:a.potentialReason,gaps:a.gaps,strengths:a.strengths,eligible:a.eligible,restriction:a.restriction,evidence:a.evidence},a.resumen)+'\n');
   else log(`[Groq] ${a.score}/${c.minScore} | ${j.title} | ${!a.spanish?'idioma rechazado':!a.eligible?'restricciones de elegibilidad':'compatibilidad insuficiente'} | ${a.resumen}`);
   save(report);
  }
  report.batchFinished=true;report.complete=report.failedOffers.length===0;save(report);return report;
 }catch(e){report.error=errorText(e);try{save(report);}catch{}throw e;}
}
async function main(){
 const dir=env.DATA_DIR||'./data';const args=new Set(process.argv.slice(2));
 if([...args].some(a=>a!=='--force'))throw new Error('Opción desconocida. Usá npm run groq:replay [-- --force]');
 const release=lock(dir);
 try{
  const c=config();const loaded=loadLocalJobs(dir),jobs=loaded.jobs;
  for(const source of loaded.sources)console.log(`[Replay] ${source.file}: ${source.records} registros`);
  for(const warning of loaded.warnings)console.warn(`[Replay] ${warning}`);
  console.log(`[Replay] ${jobs.length} IDs únicos, ${loaded.fresh} recientes, ${loaded.duplicates} duplicados locales omitidos.`);
  if(!jobs.length)throw new Error('No hay ofertas completas guardadas localmente');
  const g=new Groq(dir,env.GROQ_API_KEY||'');const before=g.used();
  console.log(`[Replay] ${jobs.length} ofertas guardadas. Sin LinkedIn, otras fuentes ni Telegram. ${args.has('--force')?'Caché omitida':'Caché habilitada'}.`);
  const file=join(dir,'groq-replay.json');
  const report=await replay(jobs,c,g,args.has('--force'),r=>atomicJson(file,{...r,localSources:loaded.sources,localDuplicates:loaded.duplicates,localWarnings:loaded.warnings},{pretty:true}));
  console.log(`[Replay] Evaluadas: ${report.evaluated}; recomendadas: ${report.recommended} (${report.compatible} compatibles, ${report.exploratory} exploratorias); duplicadas: ${report.duplicates}; tokens adicionales/reservados: ${g.used()-before}. Informe: ${file}`);
  if(report.failedOffers.length)console.warn(`[Replay] ${report.failedOffers.length} ofertas con JSON inválido conservadas en las fuentes locales; repetí el replay para reintentarlas. Las recomendaciones válidas pueden enviarse.`);
 }finally{release();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error(errorText(e));process.exitCode=1;});
