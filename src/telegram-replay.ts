import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {config,env} from './config.ts';
import {normalize,type Job} from './model.ts';
import {Store,lock} from './store.ts';
import {telegram} from './telegram.ts';
import {sleep,errorText} from './util.ts';

type Saved={id:string;title:string;company:string;url:string;score:number;spanish:boolean;resumen:string;recommended:boolean};
export function savedRecommendations(report:any):Saved[]{
 if(!report||report.complete!==true||report.error!==null||!Array.isArray(report.results)||!Number.isFinite(Date.parse(report.at))||report.evaluated!==report.results.length)throw new Error('groq-replay.json incompleto o inválido. No se enviará nada.');
 const ids=new Set<string>();
 for(const r of report.results){
  if(!r||typeof r.id!=='string'||!/^\d+$/.test(r.id)||r.url!==`https://www.linkedin.com/jobs/view/${r.id}/`||ids.has(r.id)||typeof r.title!=='string'||!r.title.trim()||typeof r.company!=='string'||!r.company.trim()||!Number.isInteger(r.score)||r.score<0||r.score>100||typeof r.spanish!=='boolean'||typeof r.recommended!=='boolean'||typeof r.resumen!=='string'||!r.resumen.trim()||(r.recommended&&(!r.spanish||r.eligible===false)))throw new Error('Oferta inválida o duplicada en groq-replay.json. No se enviará nada.');
  ids.add(r.id);
 }
 const selected=report.results.filter((r:Saved)=>r.recommended);
 if(selected.length!==report.recommended)throw new Error('Cantidad de recomendaciones inconsistente. No se enviará nada.');
 return selected.sort((a:Saved,b:Saved)=>b.score-a.score);
}
export function replayMessage(r:Saved,at:string){
 const text=[`🎯 ${r.title}`,`Empresa: ${r.company}`,'Fuente: LinkedIn',`Compatibilidad estimada: ${r.score}/100`,`Análisis IA (orientativo): ${r.resumen}`,`Evaluación guardada: ${new Date(at).toISOString().slice(0,16).replace('T',' ')} UTC`,'Reenvío de evaluación guardada; vigencia no comprobada.',`🔗 ${r.url}`].join('\n');
 if(text.length>4096)throw new Error('Mensaje guardado supera el límite de Telegram. No se truncará el análisis.');
 return text;
}
export async function sendReplay(report:any,store:Pick<Store,'seen'|'mark'>,send:(r:Saved,text:string)=>Promise<void>,limit:number,preview=false,log:(s:string)=>void=console.log,resend=false){
 const rows=savedRecommendations(report).map(r=>({r,text:replayMessage(r,report.at),j:normalize({source:'LinkedIn',id:r.id,title:r.title,company:r.company,url:r.url})!}));
 if(!Number.isInteger(limit)||limit<1)throw new Error('Límite inválido');
 let sent=0,skipped=0,pending=0;
 for(const {r,text,j} of rows){
  if(!resend&&store.seen(j)){skipped++;log(`[Telegram replay] Ya notificada: ${r.id} | ${r.title}`);continue;}
  if(sent>=limit){pending++;continue;}
  if(preview)log(text+'\n');
  else{await send(r,text);store.mark(j);log(`[Telegram replay] Enviada: ${r.id} | ${r.score}/100 | ${r.title}`);}
  sent++;
 }
 return {recommended:rows.length,sent,skipped,pending,preview};
}
async function main(){
 const args=process.argv.slice(2);if(args.some(x=>x!=='--preview'&&x!=='--resend'))throw new Error('Uso: npm run telegram:replay [-- --preview] [--resend]');
 const preview=args.includes('--preview'),resend=args.includes('--resend'),dir=env.DATA_DIR||'./data',token=env.TELEGRAM_BOT_TOKEN||'',chat=env.TELEGRAM_CHAT_ID||'';
 if(!preview&&(!token||!chat))throw new Error('Configurá TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID en .env');
 const release=lock(dir);
 try{
  const report=JSON.parse(readFileSync(join(dir,'groq-replay.json'),'utf8'));
  const c=config();const store=new Store(dir);
  console.log('[Telegram replay] Sin Groq, LinkedIn ni otras fuentes. Se reutilizan decisiones guardadas.');
  if(resend)console.log('[Telegram replay] Reenvío explícito: se incluyen ofertas ya notificadas. No se borra el historial.');
  const result=await sendReplay(report,store,async(r,text)=>{await telegram(token,'sendMessage',{chat_id:chat,text,link_preview_options:{is_disabled:true},reply_markup:{inline_keyboard:[[{text:'Ver oferta',url:r.url}]]}});await sleep(1100);},c.maxNotificationsPerRun,preview,console.log,resend);
  console.log(`[Telegram replay] ${preview?'Vista previa':'Enviadas'}: ${result.sent}; ya notificadas: ${result.skipped}; pendientes por límite: ${result.pending}; llamadas a Groq: 0.`);
 }finally{release();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error(errorText(e));process.exitCode=1;});
