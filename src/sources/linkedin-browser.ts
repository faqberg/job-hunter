import {discoverSemanticCards} from './linkedin-semantic.ts';
import {activateFullCard} from './linkedin-selection.ts';
import {identifyPage,currentSelectionEvidence} from './linkedin-identification.ts';
import {cardPriority,cardTier} from './linkedin-card-priority.ts';
import {CardReviewHints} from './linkedin-card-hints.ts';
import {excludedCompany} from '../excluded-companies.ts';
import {NavigationBudget,SearchHistory} from './linkedin-budget.ts';
import {LinkedInLocalCache,cachedJob} from './linkedin-local-cache.ts';
import {auditCheckpoint} from './linkedin-checkpoint.ts';
import {pageLimit,selectDetails,fullCardBudget} from './linkedin-full.ts';
import {atomicJson} from '../atomic-json.ts';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {normalize,type Job} from '../model.ts';
import {fresh} from '../filter.ts';
import {sleep,HttpError,norm,hash} from '../util.ts';
import {resultCount,pageQuota,searchContext,paginationControls,plannedPages,emptyPageReason} from './linkedin-pagination.ts';
import {CardHistory} from './linkedin-history.ts';
import {cardDate} from './linkedin.ts';
import {visibleMetadata,descriptionMetadata} from './linkedin-metadata.ts';
import {collectRenderedIds,resultSnapshot,resultLinkSelector} from './linkedin-scroll.ts';
import {cardSelector,discoverCardSelector,cardSnapshot,activateRenderedCards,selectionEvidence,jobTabParts,detailTitleSnapshot,cleanCardTitle,cardIdentity,isSelectedCard,cardClickPoint} from './linkedin-cards.ts';

const DAY=86400000;
const BASE='https://www.linkedin.com';
export class LinkedInBlocked extends Error {until:number;constructor(message:string,until=Date.now()+DAY){super(message);this.until=until;}}
export function searchUrl(q:string,location:string,page=0){const u=new URL('/jobs/search/',BASE);u.search=new URLSearchParams({keywords:q,location,f_TPR:'r86400',sortBy:'DD',start:String(page*25)}).toString();return u.toString();}
export function jobId(href:string){try{const u=new URL(href,BASE);if(u.origin!==BASE)return null;return u.pathname.match(/^\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/)?.[1]||(/^\/jobs\/(?:search-results|search|collections)(?:\/|$)/.test(u.pathname)&&/^\d+$/.test(u.searchParams.get('currentJobId')||'')?u.searchParams.get('currentJobId'):null);}catch{return null;}}
export function cooldown(dir:string,now=Date.now()){const file=join(dir,'linkedin-status.json');if(!existsSync(file))return;const v=JSON.parse(readFileSync(file,'utf8'));if(Number(v.until)>now)throw new LinkedInBlocked(`LinkedIn en pausa hasta ${new Date(v.until).toISOString()}: ${v.reason}`,v.until);}
export function saveCooldown(dir:string,e:LinkedInBlocked){mkdirSync(dir,{recursive:true});const file=join(dir,'linkedin-status.json');atomicJson(file,{until:e.until,reason:e.message},{pretty:true});}
export function checkAccess(status:number,url:string,body:string,retryAfter?:string){if([403,429,999].includes(status)){const seconds=Number(retryAfter);const retry=retryAfter?(Number.isFinite(seconds)?Date.now()+seconds*1000:Date.parse(retryAfter)):0;throw new LinkedInBlocked(`LinkedIn HTTP ${status}; no se reintentará durante la pausa`,Math.max(Date.now()+DAY,Number.isFinite(retry)?retry:0));}if(/\/checkpoint\/|\/challenge\/|\/authwall|\/uas\/login|\/login(?:[/?]|$)/i.test(url)||/verify (?:your identity|you are human)|verifica(?:r|ción) tu identidad|security verification|unusual activity|actividad inusual|too many requests|demasiadas solicitudes|temporarily restricted|restringida temporalmente/i.test(body))throw new LinkedInBlocked('LinkedIn requiere inicio de sesión, verificación o revisión manual');if(status>=400)throw new HttpError(status);}
async function browser(dir:string,headless:boolean){let pw:any;try{pw=await import('playwright');}catch{throw new Error('Falta Playwright: ejecutá npm install y npx playwright install chromium');}return pw.chromium.launchPersistentContext(resolve(dir,'linkedin-browser'),{headless,locale:'es-AR',viewport:{width:1366,height:900}});}
async function session(ctx:any){return (await ctx.cookies(BASE)).some((x:any)=>x.name==='li_at'&&x.value);}
export async function linkedinLogin(dir:string){cooldown(dir);const ctx=await browser(dir,false);try{const p=ctx.pages()[0]||await ctx.newPage();const res=await p.goto(BASE+'/login',{waitUntil:'domcontentloaded',timeout:45000});if(res&&[403,429,999].includes(res.status()))checkAccess(res.status(),p.url(),'',(await res.allHeaders())['retry-after']);console.log('Iniciá sesión en la ventana de Chromium. Completá las verificaciones personalmente. Cuando estés en el inicio de LinkedIn, volvé a esta terminal.');const rl=createInterface({input:stdin,output:stdout});try{await rl.question('Presioná Enter al finalizar: ');}finally{rl.close();}if(!(await session(ctx)))throw new Error('No se detectó una sesión iniciada. Repetí npm run linkedin:login.');checkAccess(200,p.url(),await p.locator('body').innerText({timeout:10000}));console.log('Sesión guardada localmente.');}catch(e){if(e instanceof LinkedInBlocked)saveCooldown(dir,e);throw e;}finally{await ctx.close();}}
export function parseVisibleDate(text:string,datetime:string|undefined,now=Date.now()){const v=norm(text);if(/republicad|reposted|compartid[oa]\s+hace|shared\s+\d+/.test(v))return null;const m=v.match(/(?:^|\s)(?:hace\s+)?\d+\s*(?:minutos?|minutes?|mins?|horas?|hours?|segundos?|seconds?|h)(?:\s+ago)?(?=\s|$|[·•,.])/);return cardDate(datetime,m?.[0].trim()||v,now);}
export function mapVisibleDetail(id:string,d:any,now=Date.now(),recentSearchAt?:string):Job|null {const publishedAt=parseVisibleDate(d.dateText||'',d.datetime||undefined,now);const j=normalize({source:'LinkedIn',id,title:d.title,company:d.company,location:d.location,description:d.description,modality:d.modality,url:`${BASE}/jobs/view/${id}/`,publishedAt,recentSearchAt});return j&&j.description&&fresh(j,now)?j:null;}
// Ordinary browser navigation of rendered job-search UI only. Respect access limits.
export function detailSearchUrl(searchPage:string,id:string){
 const u=new URL(searchPage,BASE);
 if(u.origin!==BASE||!/^\/jobs\/(?:search-results|search|collections)(?:\/|$)/.test(u.pathname)||!/^\d+$/.test(id))throw new Error('URL de resultados inválida');
 u.searchParams.set('currentJobId',id);return u.toString();
}
export function detailReasons(d:any,now=Date.now(),recentSearchAt?:string){
 const reasons:string[]=[]; if(!d.title)reasons.push('título vacío');if(!d.description)reasons.push('descripción vacía');
 const date=parseVisibleDate(d.dateText||'',d.datetime||undefined,now);
 const observed=Date.parse(recentSearchAt||'');const trusted=Number.isFinite(observed)&&observed<=now&&now-observed<=DAY;
 if(!trusted){if(!date)reasons.push('fecha no confirmada');else if(Date.parse(date)>now||now-Date.parse(date)>DAY)reasons.push('fecha fuera de 24 h');}
 if(!d.location)reasons.push('ubicación vacía (revisar filtro posterior)');return reasons;
}
export async function linkedinBrowser(c:any,dir:string,headless=false):Promise<Job[]>{
 cooldown(dir);if(!existsSync(resolve(dir,'linkedin-browser')))throw new Error('LinkedIn sin sesión: ejecutá npm run linkedin:login');
 const budget=new NavigationBudget(dir);if(!budget.can('search')){console.log('[LinkedIn] Presupuesto local de navegación agotado; no se abre Chromium.');return [];}
 const localCache=new LinkedInLocalCache(dir);localCache.persist();const searchHistory=new SearchHistory(dir);
 console.log(`[LinkedIn] Chromium ${headless?'headless (sin ventana)':'visible'}`);const ctx=await browser(dir,headless);const out:Job[]=[];const audit:any[]=[];const excludedIds=new Set<string>(),excludedCards=new Set<string>(),deferredCards=new Set<string>();const saveAudit=auditCheckpoint(dir);const persistAudit=()=>saveAudit(audit);
 try{
  if(!(await session(ctx)))throw new Error('Sesión de LinkedIn vencida: ejecutá npm run linkedin:login');
  const p=ctx.pages()[0]||await ctx.newPage();let denied:LinkedInBlocked|undefined;
  p.on('response',(r:any)=>{try{if(new URL(r.url()).origin===BASE&&[403,429,999].includes(r.status()))checkAccess(r.status(),r.url(),'',r.headers()['retry-after']);}catch(e){if(e instanceof LinkedInBlocked&&(!denied||e.until>denied.until))denied=e;}});
  const guard=()=>{if(denied)throw denied;};
  const go=async(url:string,kind:'search'|'detail')=>{guard();if(!budget.take(kind))return false;const r=await p.goto(url,{waitUntil:'domcontentloaded',timeout:45000});if(r)checkAccess(r.status(),p.url(),'',(await r.allHeaders())['retry-after']);await sleep(1200);guard();checkAccess(r?.status()||200,p.url(),await p.locator('body').innerText({timeout:10000}));return true;};
  const found=new Map<string,string>();const verifiedDetails=new Map<string,{title:string;company?:string}>();const history=new CardHistory(dir);const pending=new Map<string,Set<string>>();const cycleKeys=new Set<string>();const opt=c.linkedin;const groups:string[][]=[];const coverage:any[]=[];const queryCoverage:any[]=[];let cardAttempts=0;
  const full=opt.fullDiscovery===true;const pageCap=pageLimit(opt);
  console.log(`[LinkedIn] Cobertura amplia: hasta ${pageCap} páginas por búsqueda; se revisan todas las tarjetas elegibles visibles sin tope de 2 clics. Las empresas excluidas se omiten antes del clic; los bloqueos reales de LinkedIn siguen deteniendo la ejecución.`);
  const companyExcluded=(company:unknown)=>excludedCompany(company,c.excludedCompanies);
  const hints=new CardReviewHints(dir,c.excludedCompanies,localCache.recentRows());
  const skipCard=(card:import('./linkedin-cards.ts').CardCandidate)=>{
   if(!companyExcluded(card.company))return false;
   hints.remember(card.key.split('\n')[0],card.company);
   const key=hash(cardIdentity(card));if(!excludedCards.has(key)){excludedCards.add(key);console.log(`[LinkedIn] Empresa excluida (sin clic): ${card.company} | ${cleanCardTitle(card.key.split('\n')[0])}`);}
   const refs=[...new Set((card.jobRefs||[]).map(jobId).filter((id):id is string=>!!id))];
   if(refs.length===1)excludedIds.add(refs[0]);
   return true;
  };
  const deferCard=(card:import('./linkedin-cards.ts').CardCandidate)=>{
   if(skipCard(card))return true;
   if(!hints.defer(card))return false;
   const key=hash(cardIdentity(card));if(!deferredCards.has(key)){deferredCards.add(key);console.log(`[LinkedIn] Tarjeta similar ya revisada o excluida; diferida sin clic: ${cleanCardTitle(card.key.split('\n')[0])}`);}
   return true;
  };
  let activeCardSelector=cardSelector;
  const observeCards=async()=>{
   const rows:import('./linkedin-cards.ts').CardCandidate[]=await p.evaluate(cardSnapshot,activeCardSelector);rows.forEach(skipCard);
   const selected=rows.filter(isSelectedCard);const id=jobId(p.url());
   if(id&&selected.length===1&&companyExcluded(selected[0].company)){
    const title=cleanCardTitle(selected[0].key.split('\n')[0]);
    if(currentSelectionEvidence(selected[0],rows,id,await p.title(),await p.evaluate(detailTitleSnapshot,title))&&jobId(p.url())===id)excludedIds.add(id);
   }
   return rows;
  };
  const captured=new Set<string>();const capturedKeys=new Set<string>();let reused=0;const observedDescriptions=new Map<string,string>();
  const captureVisible=async(id:string,searchPage:string,expected?:string,expectedCompany?:string,reopened=false):Promise<boolean>=>{
   if(excludedIds.has(id)||captured.has(id))return true;
   const cached=localCache.get(id);if(cached&&(!expected||norm(cleanCardTitle(cached.title))===norm(cleanCardTitle(expected)))&&(!expectedCompany||norm(cached.company)===norm(expectedCompany))){if(companyExcluded(cached.company)){excludedIds.add(id);return true;}const j=cachedJob(cached)!;audit.push({...cached,reusedLocal:true});out.push(j);captured.add(id);for(const k of pending.get(id)||[])capturedKeys.add(k);persistAudit();reused++;return true;}
   const heading=p.getByRole('heading',{name:/^(acerca del empleo|acerca del puesto|sobre el empleo|about the job)$/i});
   await Promise.any([heading.first().waitFor({state:'visible',timeout:8000}),p.locator('#job-details, .jobs-description__content, .show-more-less-html__markup').first().waitFor({state:'visible',timeout:8000})]).catch(()=>{});guard();
   checkAccess(200,p.url(),await p.locator('body').innerText({timeout:10000}));
   if(jobId(p.url())!==id)return false;
   const tabTitle=await p.title();guard();
   const fallback=jobTabParts(tabTitle,expected);
   const d=await p.evaluate((fallback:{title:string;company:string}|null)=>{
    const visible=(el:Element)=>{const h=el as HTMLElement;return !!(h.offsetWidth||h.offsetHeight||h.getClientRects().length)&&getComputedStyle(h).visibility!=='hidden';};
    const txt=(s:string)=>{for(const el of document.querySelectorAll(s)){const v=(el as HTMLElement).innerText?.trim();if(v&&visible(el))return v;}return '';};
    const title=txt('.job-details-jobs-unified-top-card__job-title h1, .job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title')||fallback?.title||'';
    const company=txt('.job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name, .topcard__org-name-link');
    let top=document.querySelector('.job-details-jobs-unified-top-card__primary-description-container, .jobs-unified-top-card__primary-description, .topcard__flavor-row') as HTMLElement|null;
    const headingEls=Array.from(document.querySelectorAll('h1,h2,h3,[role="heading"]')).filter(visible);
    const datePattern=/(?:hace\s+\d+\s+(?:minutos?|horas?|segundos?)|\d+\s+(?:minutes?|hours?|seconds?)\s+ago)/i;
    if(!top&&title){for(const el of headingEls.filter(el=>(el as HTMLElement).innerText?.trim()===title)){let a=el.parentElement;for(let n=0;a&&n<6;n++,a=a.parentElement){const text=a.innerText||'';if(text.length<1200&&datePattern.test(text)){top=a;break;}}if(top)break;}}
    const topText=top?.innerText||'';const time=top?.querySelector('time');
    const lines=topText.split(/\n+/).map(s=>s.trim()).filter(Boolean);
    const locationLine=lines.find(s=>datePattern.test(s));
    let description=txt('#job-details, .jobs-description__content, .show-more-less-html__markup');
    if(!description){const h=headingEls.find(el=>/^(acerca del empleo|acerca del puesto|sobre el empleo|about the job)$/i.test((el as HTMLElement).innerText?.trim()));if(h){let a=h.parentElement;for(let n=0;a&&n<4;n++,a=a.parentElement){const text=a.innerText?.trim()||'';if(text.length>=100&&text.length<=25000){description=text.replace(/^(acerca del empleo|acerca del puesto|sobre el empleo|about the job)\s*/i,'');break;}}}}
    return {title,company,location:txt('.job-details-jobs-unified-top-card__primary-description-container .tvm__text:first-child, .jobs-unified-top-card__bullet, .topcard__flavor--bullet')||(locationLine?.split(/\s*[·•]\s*|hace\s+\d+/i)[0]?.trim()||''),description,dateText:topText,datetime:time?.getAttribute('datetime')||'',modality:txt('.job-details-preferences-and-skills__pill, .jobs-unified-top-card__workplace-type'),headings:headingEls.map(el=>({tag:el.tagName,text:(el as HTMLElement).innerText?.trim().slice(0,100)})).slice(0,20)};
   },fallback);
   if(!d.company)d.company=jobTabParts(tabTitle,d.title)?.company||'';
   if(!d.title||!d.company||!d.description||jobId(p.url())!==id)return false;
   if(expectedCompany&&norm(d.company)!==norm(expectedCompany))return false;
   if(expected&&cleanCardTitle(d.title).toLowerCase()!==cleanCardTitle(expected).toLowerCase())return false;
   if(companyExcluded(d.company)){hints.remember(d.title,d.company);excludedIds.add(id);console.log(`[LinkedIn] Empresa excluida en detalle: ${d.company} | ${d.title}`);audit.push({id,title:d.title,company:d.company,observedAt:new Date().toISOString(),accepted:false,reasons:['empresa excluida']});persistAudit();return true;}
   // A changing detail pane can momentarily show a previous job's description.
   // If observed under another ID, defer this capture to ordinary detail navigation.
   const descriptionKey=hash(d.description);if(expected&&!reopened&&observedDescriptions.has(descriptionKey)&&observedDescriptions.get(descriptionKey)!==id)return false;
   const metadata=await p.evaluate(visibleMetadata,{id,title:d.title,company:d.company});guard();
   const explicit=descriptionMetadata(d.description);
   if(!d.dateText&&!d.datetime){d.dateText=metadata.dateText;d.datetime=metadata.datetime;}
   if(!d.location)d.location=metadata.location||explicit.location;
   if(!d.modality)d.modality=metadata.modality||explicit.modality;
   if(jobId(p.url())!==id)return false;
   const now=Date.now();const recentSearchAt=searchContext(searchPage)&&searchContext(p.url(),undefined,id)?new Date(now).toISOString():undefined;
   const j=mapVisibleDetail(id,d,now,recentSearchAt);const reasons=detailReasons(d,now,recentSearchAt);audit.push({id,url:p.url(),...d,metadataSource:metadata.metadataSource,metadataCandidates:metadata.metadataCandidates,locationFromDescription:explicit.location,parsedDate:parseVisibleDate(d.dateText,d.datetime||undefined,now),recentSearchAt:recentSearchAt||null,dateEvidence:recentSearchAt?'filtro LinkedIn últimas 24 h':'fecha visible',accepted:!!j,reasons});
   console.log(`[LinkedIn] ${id}: ${j?'extraída':reasons.join('; ')||'normalización fallida'} | ${d.title||'(sin título)'} | descripción: ${d.description.length} caracteres`);
   if(j)out.push(j);
   persistAudit();if(j){hints.remember(d.title,d.company);localCache.put(audit[audit.length-1]);for(const k of pending.get(id)||[])capturedKeys.add(k);}captured.add(id);observedDescriptions.set(descriptionKey,id);
   history.mark(pending.get(id)||[]);history.persist();
   return true;
  };
  const totalGroups=c.searchQueries.length*opt.locations.length;let completedGroups=0;
  const searchGroups=searchHistory.order(c.searchQueries.flatMap((q:string)=>opt.locations.map((loc:string)=>({q,loc}))));
  let consecutiveUnrecognized=0;
  for(const {q,loc} of searchGroups){
   if(!budget.can('search'))break;
   const quota=pageQuota(opt.maxDetailsPerRun-cardAttempts,totalGroups-completedGroups);const groupStart=cardAttempts;
   let planned=pageCap,total:number|null=null,stopReason='límite de páginas';const signatures=new Set<string>();const groupIds=new Set<string>();const groupReport:any={query:q,location:loc,totalReported:null,pagesPlanned:pageCap,pagesVisited:0,ids:0,stopReason};queryCoverage.push(groupReport);
   for(let i=0;i<planned;i++){
   if(!await go(searchUrl(q,loc,i),'search')){stopReason='presupuesto local de navegación';break;}const link=p.locator(resultLinkSelector);
   await link.first().waitFor({state:'attached',timeout:7000}).catch(()=>{});guard();
   const actualUrl=p.url();if(!searchContext(actualUrl,i)){stopReason='página o filtro de 24 h no confirmado';console.warn(`[LinkedIn] ${q}: ${stopReason}, página ${i+1}`);break;}
   searchHistory.mark(q,loc);const bodyText=await p.locator('body').innerText({timeout:10000});const reported=resultCount(bodyText);if(reported!==null&&(i===0||total===null))total=reported;
   // Re-resolve on each page; the selector used for reading, scrolling and
   // clicking must be the same. Allow the rendered list a short time to mount.
   const discover=async()=>{
    const semantic=await p.evaluate(discoverSemanticCards,{expected:total===null?null:Math.max(0,Math.min(25,total-i*25))});guard();
    if(semantic.mode==='semantic'||semantic.ambiguous)return semantic;
    // Compatibility with verified legacy layouts and the older dynamic
    // structural fallback (which also requires independent job cues).
    const legacy=await p.evaluate(discoverCardSelector,cardSelector);guard();
    return legacy.mode!=='unrecognized'?{...legacy,diagnostics:semantic.diagnostics}:semantic;
   };
   let cardDiscovery=await discover();guard();
   for(let attempt=0;attempt<2&&cardDiscovery.mode==='unrecognized'&&reported!==0;attempt++){
    await sleep(600);guard();checkAccess(200,p.url(),await p.locator('body').innerText({timeout:10000}));guard();
    cardDiscovery=await discover();guard();
   }
   activeCardSelector=cardDiscovery.selector;
   console.log(`[LinkedIn] Detector de tarjetas: ${cardDiscovery.mode} | ${cardDiscovery.count} reconocidas | ${cardDiscovery.reason}`);
   const visibleCards=await observeCards();const signature=visibleCards.length?hash(visibleCards.map((r:any)=>cardIdentity(r)).sort().join('\n---\n')):'';
   if(!full&&i>0&&signature&&signatures.has(signature)){stopReason='página repetida: listado sin cambio';console.warn(`[LinkedIn] ${q}: ${stopReason}`);break;}
   if(signature)signatures.add(signature);
   groupReport.pagesVisited++;
   let recognizedCards=visibleCards.length;
   const scan=await collectRenderedIds(async(advance)=>{recognizedCards=Math.max(recognizedCards,(await observeCards()).length);const snap=await p.evaluate(resultSnapshot,{advance,cardSelector:activeCardSelector});for(const row of snap.companyRefs||[]){if(companyExcluded(row.company)){const id=jobId(row.href);if(id&&!excludedIds.has(id)){excludedIds.add(id);console.log(`[LinkedIn] Empresa excluida (sin abrir detalle): ${row.company} | ${id}`);}}}return snap;},jobId,()=>sleep(1000),guard);
   const controls=await p.evaluate(paginationControls);guard();
   const lateCount=resultCount(await p.locator('body').innerText({timeout:10000}));if(lateCount!==null&&(i===0||total===null))total=lateCount;
   const nextVisible=controls.next||controls.pageButtons.some((label:string)=>Number(label.match(/\d+$/)?.[0])===i+2);
   planned=plannedPages(total,pageCap,i+1,nextVisible);
   groupReport.totalReported=total;groupReport.pagesPlanned=planned;
   let ids=scan.ids.filter(id=>!excludedIds.has(id));let cardFallback:any=null;
   const selectedId=jobId(p.url());if(full&&selectedId&&ids.includes(selectedId)){const rows=await p.evaluate(cardSnapshot,activeCardSelector);const visibleSelected=rows.filter(isSelectedCard);if(visibleSelected.length===1&&!skipCard(visibleSelected[0])){const title=cleanCardTitle(visibleSelected[0].key.split('\n')[0]);if(currentSelectionEvidence(visibleSelected[0],rows,selectedId,await p.title(),await p.evaluate(detailTitleSnapshot,title))&&searchContext(p.url(),i,selectedId))await captureVisible(selectedId,p.url(),title,visibleSelected[0].company);}}
   // The new interface may render cards as buttons with no exposed job ID.
   // Full discovery processes all eligible visible cards; ordinary mode retains its configured detail quota.
   if(budget.can('card')&&(full?true:(ids.length<=1&&cardAttempts<opt.maxDetailsPerRun&&cardAttempts-groupStart<quota))){
    const available=full?fullCardBudget(recognizedCards):Math.min(opt.maxDetailsPerRun-cardAttempts,pageQuota(quota-(cardAttempts-groupStart),planned-i));
    // Restore the beginning of the result list via the cards' own scroll container.
    if(!full)await p.evaluate((selector:string)=>{const first=document.querySelector<HTMLElement>(selector);if(first){let el=first.parentElement;while(el){if(el.scrollHeight>el.clientHeight+4&&/^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY)){el.scrollTop=0;break;}el=el.parentElement;}}},activeCardSelector);
    await sleep(1000);guard();
    const selectionLog:any[]=[];
    const fingerprint=(card:any)=>hash(cardIdentity(card));
    const remember=(id:string,card:any)=>{const key=fingerprint(card);cycleKeys.add(key);if(!pending.has(id))pending.set(id,new Set());pending.get(id)!.add(key);};
    const currentRows=await p.evaluate(cardSnapshot,activeCardSelector);const selectedNow=currentRows.filter(isSelectedCard);
    const currentNow=jobId(p.url());
    if(currentNow&&ids.includes(currentNow)&&selectedNow.length===1&&!skipCard(selectedNow[0])){const title=cleanCardTitle(selectedNow[0].key.split('\n')[0]);if(!full||currentSelectionEvidence(selectedNow[0],currentRows,currentNow,await p.title(),await p.evaluate(detailTitleSnapshot,title))&&searchContext(p.url(),i,currentNow)){remember(currentNow,selectedNow[0]);if(full){guard();await captureVisible(currentNow,p.url(),title,selectedNow[0].company);}}}
    const activate=async(card:import('./linkedin-cards.ts').CardCandidate,observed?:import('./linkedin-cards.ts').CardCandidate[]):Promise<string|null|{skip:string}>=>{
       if(full){
        const record:any={priorityTier:cardTier(card),expectedTitle:cleanCardTitle(card.key.split('\n')[0]),rawTitle:card.key.split('\n')[0],confirmed:false};selectionLog.push(record);
        const result=await activateFullCard({page:p,selector:activeCardSelector,card,observed:observed||[card],expected,guard,check:async()=>{guard();checkAccess(200,p.url(),await p.locator('body').innerText({timeout:10000}));guard();},take:()=>budget.take('card'),wait:sleep,delayMs:opt.delayMs,idFromUrl:jobId,context:(url,id)=>searchContext(url,i,id)&&(!new URL(actualUrl).searchParams.has('keywords')||new URL(url).searchParams.get('keywords')===new URL(actualUrl).searchParams.get('keywords')),exclude:skipCard,isBlocked:e=>e instanceof LinkedInBlocked,record});
        if(typeof result==='string'){
         const title=record.expectedTitle,company=card.company;const previous=verifiedDetails.get(result);
         if(previous&&(norm(previous.title)!==norm(title)||norm(previous.company||'')!==norm(company||''))){record.confirmed=false;record.reason='ID contradice una identidad ya confirmada';return {skip:record.reason};}
         verifiedDetails.set(result,{title,company});record.previouslyReviewed=history.priority(fingerprint(card))>0;remember(result,card);
         console.log(`[LinkedIn] tarjeta seleccionada: ${title} -> ${result} | clic y panel verificados`);
         if(record.confirmation?.uniqueIdentity)await captureVisible(result,p.url(),title,company);
        }else if(record.reason)console.warn(`[LinkedIn] ${record.reason}: ${record.expectedTitle} (ID ${record.afterId||'-'}, anterior ${record.beforeId||'-'})`);
        return result;
       }
       guard();if(!budget.can('card'))return {skip:'presupuesto de navegación'};if(capturedKeys.has(fingerprint(card)))return {skip:'tarjeta similar ya recuperada en este ciclo; identidad no confirmada, diferida'};const current=await p.evaluate(cardSnapshot,activeCardSelector);const exact=current.filter((r:any)=>cardIdentity(r)===cardIdentity(card));if(exact.length!==1)return {skip:'tarjeta ya no localizada de forma única (sin clic)'};
       if(deferCard(exact[0]))return {skip:'empresa excluida o tarjeta similar diferida (sin clic)'};
       const target=p.locator(activeCardSelector).nth(exact[0].index);
       const rawTitle=exact[0].key.split('\n')[0];const title=cleanCardTitle(rawTitle);const prior=jobId(p.url());const wasSelected=isSelectedCard(exact[0]);
       const record:any={priorityTier:cardTier(exact[0]),expectedTitle:title,rawTitle,wasSelected,beforeId:prior,method:'click en título',afterId:null,pageTitle:'',detailTitles:[],confirmed:false};
       selectionLog.push(record);
       // Prefer the exact job title. If its markup is ambiguous, use the identified
       // card's own ordinary selection surface, never nested action controls.
       let clickStarted=false;
       try{
        let label=target.getByText(rawTitle,{exact:true});
        if(await label.count()!==1&&rawTitle!==title)label=target.getByText(title,{exact:true});
        const unique=await label.count()===1;
        const safe=unique&&await label.evaluate((el:HTMLElement)=>{const root=el.closest('div[role="button"][tabindex]');const action=el.closest('button,a,[role="button"]');return !!root&&(action===root||!!action&&action.tagName==='A'&&/^\/jobs\/(?:view|search-results|search|collections)\//.test(action.getAttribute('href')||''));});
        if(safe){guard();checkAccess(200,p.url(),await p.locator('body').innerText({timeout:10000}));guard();if(!budget.take('card'))return {skip:'presupuesto de navegación'};clickStarted=true;await label.click({timeout:5000});}
        else{
         record.method='click en superficie de tarjeta';
         record.titleMatchCount=await label.count();
         const handle=await target.elementHandle({timeout:3000});
         if(!handle){record.reason='tarjeta no disponible (sin clic)';return {skip:record.reason};}
         let point:any;
         try{
          await handle.scrollIntoViewIfNeeded({timeout:3000});guard();
          const key=await handle.evaluate((el:HTMLElement)=>(el.innerText||'').split(/\n+/).map(s=>s.trim()).filter(Boolean).slice(0,3).join('\n'));
          if(cardIdentity({index:0,key})!==cardIdentity(exact[0])){record.reason='identidad de tarjeta cambió (sin clic)';return {skip:record.reason};}
          point=await handle.evaluate(cardClickPoint,[rawTitle,title]);
          guard();checkAccess(200,p.url(),await p.locator('body').innerText({timeout:10000}));guard();
          if(!point){record.reason='sin superficie segura de tarjeta (sin clic)';return {skip:record.reason};}
          if(!budget.take('card'))return {skip:'presupuesto de navegación'};clickStarted=true;await handle.click({position:point,timeout:5000});
         }finally{await handle.dispose();}
        }
       }catch(e){guard();if(e instanceof LinkedInBlocked)throw e;record.reason=clickStarted?'clic no completado o estado incierto':'tarjeta no disponible antes del clic';return clickStarted?null:{skip:record.reason};}
       await sleep(Math.max(1200,opt.delayMs));guard();
       // Poll the visible pane for a delayed update; no additional clicks or requests.
       for(let attempt=0;attempt<5;attempt++){
        guard();checkAccess(200,p.url(),await p.locator('body').innerText({timeout:10000}));guard();
        record.afterId=jobId(p.url());record.pageTitle=await p.title();record.detailTitles=await p.evaluate(detailTitleSnapshot,title);guard();
        if((wasSelected||record.afterId!==prior)&&selectionEvidence(title,record.afterId,record.pageTitle,record.detailTitles)){
         record.confirmed=true;record.previouslyReviewed=history.priority(fingerprint(card))>0;remember(record.afterId,card);console.log(`[LinkedIn] tarjeta seleccionada: ${title} -> ${record.afterId}`);return record.afterId;
        }
        if(attempt<4)await sleep(500);
       }
       record.reason=!record.afterId?'ID no disponible':record.afterId===prior?'ID sin cambio tras seleccionar otra tarjeta o título no confirmado':'ID cambiado pero título no confirmado';
       console.warn(`[LinkedIn] ${record.reason}: ${title} (ID ${record.afterId||'-'}, anterior ${prior||'-'})`);
       return null;
      };
    const priority=(card:import('./linkedin-cards.ts').CardCandidate)=>cardPriority(card,history.priority(fingerprint(card)),cycleKeys.has(fingerprint(card)));
    const expected=total===null?null:Math.max(0,Math.min(25,total-i*25));
    const pageRecord=(result:any)=>({query:q,location:loc,page:i+1,start:i*25,totalReported:total,pagesPlanned:planned,nextVisible,...scan,cardDiscovery,recognizedCards:Math.max(recognizedCards,result.candidates),ids:result.ids.filter((id:string)=>!excludedIds.has(id)),cardFallback:{...result,selections:selectionLog},coverageWarning:result.complete?null:'identificación incompleta o total no verificable'});
    const checkpoint=(result:any)=>atomicJson(join(dir,'linkedin-coverage.json'),{searches:[...coverage,pageRecord(result)],queryCoverage,partial:true},{pretty:true});
    if(full){
     cardFallback=await identifyPage({known:ids,expected,guard,read:async()=>{guard();if(!searchContext(p.url(),i))throw new Error('Contexto de búsqueda cambió durante identificación');return observeCards();},parse:jobId,exclude:skipCard,priority,activate,
      scroll:async action=>{guard();checkAccess(200,p.url(),await p.locator('body').innerText({timeout:10000}));guard();if(!searchContext(p.url(),i))throw new Error('Contexto de búsqueda cambió durante identificación');return p.evaluate(resultSnapshot,{advance:action==='advance',reset:action==='reset',cardSelector:activeCardSelector});},wait:()=>sleep(1000),
      selectedId:async card=>{const id=jobId(p.url());const title=cleanCardTitle(card.key.split('\n')[0]);const rows=await p.evaluate(cardSnapshot,activeCardSelector);if(!id||!currentSelectionEvidence(card,rows,id,await p.title(),await p.evaluate(detailTitleSnapshot,title))||!searchContext(p.url(),i,id)||jobId(p.url())!==id)return null;remember(id,card);await captureVisible(id,p.url(),title,card.company);return id;},checkpoint});
     recognizedCards=Math.max(recognizedCards,cardFallback.candidates);
     console.log(`[LinkedIn] Identificación página ${i+1}: ${cardFallback.identified} confirmadas, ${cardFallback.excluded} excluidas, ${cardFallback.unresolved} sin resolver, ${cardFallback.missing??'?'} no observadas; ${cardFallback.complete?'cobertura verificada':'cobertura parcial'}`);
    }else cardFallback=await activateRenderedCards({known:ids,limit:Math.min(available,budget.remaining),guard,currentId:()=>jobId(p.url()),read:observeCards,exclude:card=>deferCard(card)||capturedKeys.has(fingerprint(card)),priority,activate});
    cardFallback.selections=selectionLog;
    cardAttempts+=cardFallback.attempts;ids=cardFallback.ids.filter((id:string)=>!excludedIds.has(id));console.log(`[LinkedIn] tarjetas sin enlace: ${cardFallback.candidates} candidatas, ${cardFallback.attempts} selecciones, ${cardFallback.ids.length} IDs confirmados`);
   }
   coverage.push({query:q,location:loc,page:i+1,start:i*25,totalReported:total,pagesPlanned:planned,nextVisible,...scan,cardDiscovery,recognizedCards,ids,cardFallback,coverageWarning:full?(cardFallback?.complete?null:'identificación incompleta o total no verificable'):ids.length<=1?'0 o 1 ID reconocido: cobertura no verificada':cardFallback?'cobertura parcial: selección de tarjetas limitada':scan.coverageWarning});
   mkdirSync(dir,{recursive:true});writeFileSync(join(dir,'linkedin-coverage.json'),JSON.stringify({searches:coverage,queryCoverage,partial:true},null,2),{mode:0o600});
   if(!ids.length&&!(full&&cardFallback?.complete)){const body=await p.locator('body').innerText();guard();checkAccess(200,p.url(),body);stopReason=emptyPageReason(body,i+1,total);console.warn(`[LinkedIn] ${q}: ${stopReason}; se conservan los IDs anteriores`);if(!full||i+1>=planned)break;}
   groups.push(ids);for(const id of ids){groupIds.add(id);if(!found.has(id))found.set(id,detailSearchUrl(actualUrl,id));}
   groupReport.ids=groupIds.size;
   console.log(`[LinkedIn] ${q} / ${loc}: ${scan.initial} iniciales -> ${ids.length} tras recorrer lista; página ${i+1}; ${scan.scrollable?(scan.end?'fin del scroll alcanzado':'recorrido parcial'):'contenedor no identificado'}`);if(full?!cardFallback?.complete:ids.length<=1)console.warn(`[LinkedIn] ${q}: cobertura no verificada`);await sleep(opt.delayMs);guard();
   const expectedOnPage=total===null?null:Math.max(0,Math.min(25,total-i*25));
   consecutiveUnrecognized=recognizedCards===0&&ids.length<=1&&expectedOnPage!==null&&expectedOnPage>1?consecutiveUnrecognized+1:0;
   if(full&&consecutiveUnrecognized>=2){stopReason='detector sin tarjetas en dos páginas consecutivas; extracción parcial detenida';console.warn(`[LinkedIn] ${stopReason}. Revisar linkedin-coverage.json antes de repetir.`);break;}
   if(i+1>=planned)stopReason=total!==null&&Math.ceil(total/25)>pageCap?'límite de páginas: quedan páginas pendientes':total!==null?'páginas según total informado recorridas':nextVisible?'límite de páginas: hay siguiente visible':'sin siguiente visible; total desconocido';
  }groupReport.stopReason=stopReason;groupReport.unreviewedMinimum=total===null?null:Math.max(0,total-groupIds.size);const pageRows=coverage.filter(x=>x.query===q&&x.location===loc);if(full){groupReport.cardsObserved=pageRows.reduce((n,x)=>n+(x.cardFallback?.candidates||0),0);groupReport.cardsIdentified=pageRows.reduce((n,x)=>n+(x.cardFallback?.identified||0),0);groupReport.cardsExcluded=pageRows.reduce((n,x)=>n+(x.cardFallback?.excluded||0),0);groupReport.cardsUnresolved=pageRows.reduce((n,x)=>n+(x.cardFallback?.unresolved||0),0);groupReport.unreviewedMinimum=total===null?null:Math.max(0,total-groupReport.cardsIdentified-groupReport.cardsExcluded);const pageIds=pageRows.map(x=>JSON.stringify([...new Set(x.cardFallback?.cards.filter((r:any)=>r.status==='identified').map((r:any)=>r.id)||[])].sort()));const nonempty=pageIds.filter(x=>x!=='[]');groupReport.discoveryComplete=total!==null&&pageRows.length>=Math.max(1,Math.ceil(total/25))&&pageRows.every(x=>x.cardFallback?.complete)&&new Set(nonempty).size===nonempty.length;}else groupReport.discoveryComplete=total!==null&&groupIds.size>=total&&groupReport.pagesVisited>=Math.ceil(total/25)&&! /sin tarjetas reconocibles|página repetida|no confirmado/.test(stopReason);completedGroups++;
  mkdirSync(dir,{recursive:true});writeFileSync(join(dir,'linkedin-coverage.json'),JSON.stringify({searches:coverage,queryCoverage,partial:true},null,2),{mode:0o600});
  console.log(`[LinkedIn] ${q}: ${groupReport.pagesVisited}/${groupReport.pagesPlanned} páginas; ${groupIds.size}/${total??'?'} identificadores; ${stopReason}`);
  if(full&&consecutiveUnrecognized>=2)break;
  }
  // Round robin over searches, without throwing away surplus candidates before deduplication.
  const selected=selectDetails(groups.map(g=>g.filter(id=>!excludedIds.has(id))),full?undefined:opt.maxDetailsPerRun);
  console.log(`[LinkedIn] ${found.size} identificadores únicos; ${selected.length} detalles a revisar; ${excludedCards.size} tarjetas excluidas por empresa; ${excludedIds.size} IDs excluidos`);
  const reportCoverage=()=>{const audited=new Set(audit.filter(x=>x.title&&x.description).map(x=>x.id));const accepted=new Set(audit.filter(x=>x.accepted).map(x=>x.id));for(const g of queryCoverage){const ids=new Set<string>(coverage.filter(x=>x.query===g.query&&x.location===g.location).flatMap(x=>x.ids));g.detailsExtracted=[...ids].filter(id=>audited.has(id)).length;g.accepted=[...ids].filter(id=>accepted.has(id)).length;g.notExtracted=[...ids].filter(id=>!audited.has(id)&&!excludedIds.has(id)).length;g.complete=Boolean(g.discoveryComplete)&&g.notExtracted===0;}
   mkdirSync(dir,{recursive:true});writeFileSync(join(dir,'linkedin-coverage.json'),JSON.stringify({searches:coverage,queryCoverage,pageCap,unique:found.size,selected:selected.length,notSelected:Math.max(0,found.size-selected.length),detailsExtracted:audited.size,accepted:accepted.size,partial:queryCoverage.length<totalGroups||audit.length<selected.length||queryCoverage.some(g=>!g.complete),maxDetailsPerRun:full?null:opt.maxDetailsPerRun,fullDiscovery:full,cardAttempts,historyEntries:history.size,rotation:true,navigationBudget:budget.snapshot(),searchGroupsTotal:totalGroups,searchGroupsVisited:queryCoverage.length,reusedLocal:reused,excludedCompanyCards:excludedCards.size,excludedCompanyIds:excludedIds.size,deferredSimilarCards:deferredCards.size,coverageLimitedByBudget:!budget.can('search')||!budget.can('detail')},null,2),{mode:0o600});};
  reportCoverage();
  for(const id of selected){
   if(excludedIds.has(id)||captured.has(id))continue;
   const expectedDetail=verifiedDetails.get(id);const cached=localCache.get(id);if(cached&&(!expectedDetail||norm(cleanCardTitle(cached.title))===norm(cleanCardTitle(expectedDetail.title))&&(!expectedDetail.company||norm(cached.company)===norm(expectedDetail.company)))){if(companyExcluded(cached.company)){excludedIds.add(id);continue;}audit.push({...cached,reusedLocal:true});out.push(cachedJob(cached)!);captured.add(id);persistAudit();reused++;continue;}
   if(!await go(found.get(id)!,'detail'))break;
   const ok=await captureVisible(id,found.get(id)!,expectedDetail?.title,expectedDetail?.company,true);
   if(!ok){audit.push({id,url:p.url(),accepted:false,reasons:['detalle no confirmado o incompleto']});persistAudit();console.warn(`[LinkedIn] ${id}: detalle no confirmado o incompleto`);}
   reportCoverage();await sleep(opt.delayMs);guard();
  }
  reportCoverage();console.log('[LinkedIn] Navegación:',JSON.stringify(budget.snapshot()),'reutilizadas:',reused);
  return out;
 }catch(e){if(e instanceof LinkedInBlocked)saveCooldown(dir,e);atomicJson(join(dir,'linkedin-interruption.json'),{at:new Date().toISOString(),reason:e instanceof Error?e.message:String(e),completeOffers:out.length,auditRows:audit.length,blocked:e instanceof LinkedInBlocked,until:e instanceof LinkedInBlocked?e.until:null},{pretty:true});if(out.length){console.warn(`[LinkedIn] Extracción interrumpida: ${e instanceof Error?e.message:'error'}. Se conservan ${out.length} ofertas completas; no se reintenta el acceso en este ciclo.`);return out;}throw e;}finally{try{persistAudit();atomicJson(join(dir,'linkedin-navigation-last.json'),{at:new Date().toISOString(),...budget.snapshot(),completeOffers:out.length,excludedCompanyCards:excludedCards.size,excludedCompanyIds:excludedIds.size,deferredSimilarCards:deferredCards.size},{pretty:true});}finally{await ctx.close();}}
}
