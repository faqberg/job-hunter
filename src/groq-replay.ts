import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {config,env} from './config.ts';
import {normalize,keys,type Job} from './model.ts';
import {prefilter as evaluate} from './filter.ts';
import {Groq,type Assessment} from './ai.ts';
import {lock} from './store.ts';
import {format} from './telegram.ts';
import {atomicJson} from './atomic-json.ts';
import {errorText} from './util.ts';

export function jobsFromAudit(rows:unknown):Job[]{
 if(!Array.isArray(rows))throw new Error('linkedin-audit.json inválido: se esperaba un array');
 const jobs:Job[]=[];
 for(const r of rows){
  if(!r||r.accepted!==true||!/^\d+$/.test(String(r.id))||typeof r.description!=='string'||!r.description.trim())continue;
  const j=normalize({source:'LinkedIn',id:String(r.id),url:`https://www.linkedin.com/jobs/view/${r.id}/`,title:r.title,company:r.company,location:r.location,description:r.description,modality:r.modality,publishedAt:r.parsedDate,recentSearchAt:r.recentSearchAt});
  if(j)jobs.push(j);
 }
 return jobs;
}
export async function replay(jobs:Job[],c:any,groq:{assess:(j:Job,c:any,force?:boolean)=>Promise<Assessment>},force=false,save:(report:any)=>void=()=>{},log:(...args:any[])=>void=console.log){
 const reasons:Record<string,number>={};
 const candidates=jobs.map(j=>({j,e:evaluate(j,c)})).filter(({e})=>{reasons[e.reason]=(reasons[e.reason]||0)+1;return e.accepted;}).sort((a,b)=>b.e.score-a.e.score||Date.parse(b.j.publishedAt||'1970-01-01')-Date.parse(a.j.publishedAt||'1970-01-01'));
 const report={at:new Date().toISOString(),force,total:jobs.length,filters:reasons,candidates:candidates.length,evaluated:0,duplicates:0,recommended:0,complete:false,error:null as string|null,results:[] as any[]};
 const batch=new Set<string>();
 log('Filtros:',reasons);
 save(report);
 try{
  for(const {j,e} of candidates){
   const ks=keys(j);if(ks.some(k=>batch.has(k))){report.duplicates++;continue;}
   // Recheck freshness before sending anything to the model; never renew dates.
   if(!evaluate(j,c).accepted)continue;
   const a=await groq.assess(j,c,force);
   ks.forEach(k=>batch.add(k));
   const recommended=a.spanish&&a.eligible===true&&a.score>=c.minScore&&evaluate(j,c).accepted;
   report.evaluated++;if(recommended)report.recommended++;
   report.results.push({id:j.id,title:j.title,company:j.company,url:j.url,score:a.score,spanish:a.spanish,eligible:a.eligible,resumen:a.resumen,recommended});
   if(recommended)log('\n'+format(j,{...e,score:a.score},a.resumen)+'\n');
   else log(`[Groq] ${a.score}/${c.minScore} | ${j.title} | ${!a.spanish?'idioma rechazado':!a.eligible?'restricciones de elegibilidad':'compatibilidad insuficiente'} | ${a.resumen}`);
   save(report);
  }
  report.complete=true;save(report);return report;
 }catch(e){report.error=errorText(e);try{save(report);}catch{}throw e;}
}
async function main(){
 const dir=env.DATA_DIR||'./data';const args=new Set(process.argv.slice(2));
 if([...args].some(a=>a!=='--force'))throw new Error('Opción desconocida. Usá npm run groq:replay [-- --force]');
 const release=lock(dir);
 try{
  const c=config();const rows=JSON.parse(readFileSync(join(dir,'linkedin-audit.json'),'utf8'));const jobs=jobsFromAudit(rows);
  if(!jobs.length)throw new Error('No hay ofertas completas aceptadas en linkedin-audit.json');
  const g=new Groq(dir,env.GROQ_API_KEY||'');const before=g.used();
  console.log(`[Replay] ${jobs.length} ofertas guardadas. Sin LinkedIn, otras fuentes ni Telegram. ${args.has('--force')?'Caché omitida':'Caché habilitada'}.`);
  const file=join(dir,'groq-replay.json');
  const report=await replay(jobs,c,g,args.has('--force'),r=>atomicJson(file,r,{pretty:true}));
  console.log(`[Replay] Evaluadas: ${report.evaluated}; recomendadas: ${report.recommended}; duplicadas: ${report.duplicates}; tokens adicionales/reservados: ${g.used()-before}. Informe: ${file}`);
 }finally{release();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error(errorText(e));process.exitCode=1;});
