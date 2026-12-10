// Rendered DOM only: no private endpoints, hidden application state, or access bypass.
export type ResultSnapshot = {hrefs:string[]; scrollable:boolean; atEnd:boolean; moved:boolean; position?:number; diagnostic?:any;companyRefs?:{href:string;company:string}[]};
export const resultLinkSelector = 'a[href*="/jobs/view/"], a[href*="currentJobId="], [data-job-id], [data-occludable-job-id], [data-job-urn], [data-entity-urn*="jobPosting"], [data-urn*="jobPosting"]';
export function resultSnapshot(input:boolean|{advance:boolean;cardSelector:string;reset?:boolean}):ResultSnapshot {
 const advance=typeof input==='boolean'?input:input.advance;
 const cards=typeof input==='boolean'?[]:Array.from(document.querySelectorAll<HTMLElement>(input.cardSelector)).filter(el=>{const r=el.getBoundingClientRect();return r.width>=160&&r.height>=38&&r.left<innerWidth*.55&&r.right<=innerWidth*.75&&getComputedStyle(el).visibility!=='hidden';});
 const selector='a[href*="/jobs/view/"], a[href*="currentJobId="], [data-job-id], [data-occludable-job-id], [data-job-urn], [data-entity-urn*="jobPosting"], [data-urn*="jobPosting"]';
 const attrNames=['data-job-id','data-occludable-job-id','data-job-urn','data-entity-urn','data-urn'];
 const visible=(el:Element)=>el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';
 const markers=Array.from(document.querySelectorAll(selector)).filter(visible);
 const identify=(el:Element)=>{
  const out:string[]=[];
  if(el.tagName==='A'){
   try{const u=new URL(el.getAttribute('href')||'',location.href);if(u.origin===location.origin&&(/^\/jobs\/view\//.test(u.pathname)||(/^\/jobs\/(?:search-results|search|collections)(?:\/|$)/.test(u.pathname)&&/^\d+$/.test(u.searchParams.get('currentJobId')||''))))out.push(u.pathname+(u.searchParams.has('currentJobId')?'?currentJobId='+u.searchParams.get('currentJobId'):''));}catch{}
  }
  for(const key of attrNames){const raw=el.getAttribute(key)||'';const id=(key==='data-job-id'||key==='data-occludable-job-id')&&/^\d+$/.test(raw)?raw:raw.match(/^urn:li:(?:fsd_|fs_)?jobPosting:(\d+)$/i)?.[1];if(id)out.push('/jobs/view/'+id+'/');}
  return out;
 };
 const scrolls=Array.from(document.querySelectorAll<HTMLElement>('main,section,div,ul,ol,[role="list"],[role="listbox"]')).filter(el=>visible(el)&&el.clientHeight>=100&&el.scrollHeight>el.clientHeight+4&&/^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY));
 const scored=scrolls.map(el=>{
  const rect=el.getBoundingClientRect();const inside=markers.filter(m=>el.contains(m));
  const unique=new Set(inside.flatMap(identify)).size;
  const items=Array.from(el.querySelectorAll('li,[role="listitem"],[role="option"], [data-job-id], [data-occludable-job-id], [data-view-name*="job-card"], [data-view-name*="job-search-result"]')).filter(visible).length;
  const label=[el.className,el.id,el.getAttribute('aria-label'),el.getAttribute('data-view-name')].map(String).join(' ');
  const hint=/jobs.search.results|job.results|job.list|jobs.list|resultados de empleo|search results/i.test(label);
  const left=rect.left<innerWidth*0.55&&rect.width<innerWidth*0.85;
  const cardCount=cards.filter(card=>el.contains(card)).length;
  // A list of actual job cards outranks a detail pane full of generic LI elements.
  const score=(cardCount?1000+cardCount*10:0)+(hint?30:0)+(left?20:0)+Math.min(items,25)*2+Math.min(unique,25)*3;
  return {el,score,items,unique,left,hint,cardCount};
 }).filter(c=>cards.length?c.left&&c.cardCount>0:c.hint||c.left&&(c.items>0||c.unique>0)).sort((a,b)=>b.score-a.score);
 const scroller=scored[0]?.el;
 const relevant=scroller?markers.filter(a=>scroller.contains(a)):cards.length?markers.filter(a=>cards.some(card=>card.contains(a))):markers;
 const hrefs=[...new Set(relevant.flatMap(identify))];
 // Other rendered layouts may expose a job ID in a standard result card.
 // Associate only an explicit, visible company label and an unambiguous job ID.
 const companyRefs:{href:string;company:string}[]=[];
 const roots=[...new Set(relevant.map(m=>m.closest('.job-card-container, li.jobs-search-results__list-item, .job-card-list')).filter(Boolean))] as Element[];
 for(const root of roots){
  const refs=[...new Set(relevant.filter(m=>root.contains(m)).flatMap(identify).map(h=>{const [path,query]=h.split('?');const id=path.match(/^\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/)?.[1]||new URLSearchParams(query).get('currentJobId');return id&&/^\d+$/.test(id)?'/jobs/view/'+id+'/':null;}).filter((h):h is string=>!!h))];
  const names=[...new Set(Array.from(root.querySelectorAll<HTMLElement>('.job-card-container__primary-description, .job-card-container__company-name, .artdeco-entity-lockup__subtitle, a[href*="/company/"]')).filter(visible).map(h=>h.innerText?.trim()).filter(Boolean))];
  if(refs.length===1&&names.length===1)companyRefs.push({href:refs[0],company:names[0]});
 }
 // Capture only structural facts, not HTML, cookies, raw tracking URLs, or profile data.
 const diagScope=scroller||document.querySelector('main')||document.body;
 const structure=Array.from(diagScope.querySelectorAll('a,button,[role="button"],[role="link"],li,[role="listitem"],[role="option"],[data-view-name],[data-job-id],[data-occludable-job-id]')).filter(visible).slice(0,180).map(el=>({
  tag:el.tagName,role:el.getAttribute('role')||'',classes:(el.getAttribute('class')||'').slice(0,200),
  viewName:(el.getAttribute('data-view-name')||'').slice(0,100),
  attributes:el.getAttributeNames().filter(n=>n.startsWith('data-')||['href','role','aria-label','tabindex'].includes(n)),
  jobRefs:identify(el),
  hrefPath:el.tagName==='A'?(()=>{try{const u=new URL(el.getAttribute('href')||'',location.href);return u.origin===location.origin&&/^\/jobs\//.test(u.pathname)?u.pathname:'';}catch{return '';}})():'',
 }));
 const diagnostic={candidateScrollers:scored.slice(0,5).map(c=>({classes:(c.el.getAttribute('class')||'').slice(0,200),score:c.score,items:c.items,unique:c.unique,left:c.left,hint:c.hint,cardCount:c.cardCount})),markersInDocument:markers.length,markersInList:relevant.length,structure};
 if(!scroller)return {hrefs,companyRefs,scrollable:false,atEnd:true,moved:false,diagnostic};
 const before=scroller.scrollTop;
 const atEnd=before+scroller.clientHeight>=scroller.scrollHeight-4;
 if(typeof input!=='boolean'&&input.reset)scroller.scrollTop=0;
 else if(advance&&!atEnd)scroller.scrollTop=Math.min(scroller.scrollHeight,before+Math.max(80,Math.floor(scroller.clientHeight*0.75)));
 return {hrefs,companyRefs,scrollable:true,atEnd,position:scroller.scrollTop,moved:Math.abs(scroller.scrollTop-before)>1,diagnostic};
}
export async function collectRenderedIds(read:(advance:boolean)=>Promise<ResultSnapshot>,parse:(href:string)=>string|null,wait:()=>Promise<void>,guard:()=>void,maxSteps=24){
 const ids=new Set<string>();let steps=0;let end=false;let scrollable=false;let stagnant=0;let previousSize=0;let lastDiagnostic:any;
 const add=(s:ResultSnapshot)=>{for(const href of s.hrefs){const id=parse(href);if(id)ids.add(id);}scrollable ||= s.scrollable;if(s.diagnostic)lastDiagnostic=s.diagnostic;};
 guard();const first=await read(false);add(first);const initial=ids.size;
 for(;steps<maxSteps;steps++){
  guard();const snap=await read(true);add(snap);guard();
  if(!snap.scrollable){break;}
  await wait();guard();const after=await read(false);add(after);guard();
  if(snap.atEnd&&after.atEnd&&ids.size===previousSize){stagnant++;}else{stagnant=0;}
  previousSize=ids.size;
  if(stagnant>=2){end=true;break;}
  if(!snap.moved&&!snap.atEnd){break;}
 }
 return {ids:[...ids],initial,steps:Math.min(steps+1,maxSteps),scrollable,end,diagnostic:{first:first.diagnostic,last:lastDiagnostic},coverageWarning:ids.size<=1?'0 o 1 ID reconocido: cobertura no verificada':null};
}
