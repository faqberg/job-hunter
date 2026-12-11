// Fallback for rendered, keyboard-accessible job cards without href or job ID.
// Only ordinary UI selection; no private APIs, hidden data or restriction bypass.
// Known signatures are preferred. Unknown layouts require independently
// corroborated job-card structure, never arbitrary role=button elements.
// December 9: makg4m/makf1m/makh99 appears once per reported result.
export const cardSelector=[
 'div[role="button"][tabindex].i5rg3i.i5rf1e.i5rh85.i5rko2.i5rko1',
 'div[role="button"][tabindex].juqg3i.juqf1e.juqh85.juqko3.juqko2',
 'div[role="button"][tabindex].makg4m.makf1m.makh99.makkqi.makkqh',
 // December 10: same repeated result structure, regenerated CSS classes.
 'div[role="button"][tabindex].mqxg4z.mqxf1z.mqxiam.mqxkrd.mqxkrc',
].join(', ');
// Self-contained browser evaluation. Derive a page-local selector only from
// rendered cards, their geometry and job-specific accessible controls.
// A generic button family, repeated CSS classes or a count alone is not evidence.
export function discoverCardSelector(known:string){
 const base='div[role="button"][tabindex]';
 const visible=(el:HTMLElement)=>{const r=el.getBoundingClientRect();return r.width>=160&&r.height>=38&&r.left<innerWidth*.55&&r.right<=innerWidth*.75&&getComputedStyle(el).visibility==='visible';};
 const lines=(el:HTMLElement)=>(el.innerText||'').split(/\n+/).map(s=>s.trim()).filter(Boolean);
 const knownRows=Array.from(document.querySelectorAll<HTMLElement>(known)).filter(el=>visible(el)&&lines(el).length>=2&&(el.innerText||'').length<=1200);
 if(knownRows.length)return {selector:known,mode:'known',count:knownRows.length,reason:'firma conocida'};
 const normalize=(s:string)=>s.normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
 const hasJobRef=(el:HTMLElement)=>[el,...el.querySelectorAll<HTMLElement>('a[href*="/jobs/view/"], [data-job-id], [data-occludable-job-id], [data-job-urn]')].some(node=>{
  if(!node.getClientRects().length||getComputedStyle(node).visibility!=='visible')return false;
  if(node.tagName==='A'){try{const u=new URL(node.getAttribute('href')||'',location.href);if(u.origin===location.origin&&/^\/jobs\/view\/(?:[^/]*-)?\d+\/?$/.test(u.pathname))return true;}catch{}}
  return ['data-job-id','data-occludable-job-id'].some(k=>/^\d+$/.test(node.getAttribute(k)||''))||/^urn:li:(?:fsd_|fs_)?jobPosting:\d+$/i.test(node.getAttribute('data-job-urn')||'');
 });
 const cue=(el:HTMLElement)=>{
  if(hasJobRef(el))return true;
  const title=normalize(lines(el)[0]||'').replace(/^(?:seleccionad[oa]|selected)\s*,\s*/,'').replace(/\s*\((?:empleo verificado|verified job)\)$/,'');
  const controls=Array.from(el.querySelectorAll<HTMLElement>('button[aria-label]'));
  // Some layouts put the dismiss control immediately next to the card.
  const sibling=el.nextElementSibling as HTMLElement|null;
  if(sibling?.matches('button[aria-label]'))controls.push(sibling);
  return controls.some(b=>{
   if(!b.getClientRects().length||getComputedStyle(b).visibility!=='visible')return false;
   const label=normalize(b.getAttribute('aria-label')||'');
   return /^(?:descartar|ocultar|dismiss|hide|no me interesa)\b/.test(label)&&(/\b(?:empleo|puesto|oferta|resultado|job|position|listing|result)\b/.test(label)||title.length>=5&&label.includes(title));
  });
 };
 const families=new Map<string,HTMLElement[]>();
 for(const el of Array.from(document.querySelectorAll<HTMLElement>(base))){
  const text=el.innerText||'';if(!visible(el)||lines(el).length<3||text.length>1200||!cue(el))continue;
  const classes=Array.from(el.classList).sort();if(!classes.length)continue;
  const selector=base+classes.map(c=>'.'+CSS.escape(c)).join('');
  const rows=families.get(selector)||[];rows.push(el);families.set(selector,rows);
 }
 const valid:{selector:string;count:number}[]=[];
 for(const [selector,rows] of families){
  // Do not let a generated selector also target unrelated controls.
  const matches=Array.from(document.querySelectorAll<HTMLElement>(selector));
  if(matches.length!==rows.length||matches.some(el=>!rows.includes(el)))continue;
  // Require a coherent vertical list, not isolated buttons across the page.
  const rects=rows.map(el=>el.getBoundingClientRect()).sort((a,b)=>a.top-b.top);
  if(rects.some((r,i)=>Math.abs(r.left-rects[0].left)>24||Math.abs(r.width-rects[0].width)>32||(i>0&&r.top<rects[i-1].bottom-4)))continue;
  let ancestor=rows[0].parentElement;
  while(ancestor&&!rows.every(el=>ancestor!.contains(el)))ancestor=ancestor.parentElement;
  if(!ancestor||ancestor===document.body||ancestor===document.documentElement)continue;
  const bounds=ancestor.getBoundingClientRect();if(bounds.left>=innerWidth*.55||bounds.width>=innerWidth*.85)continue;
  // A single unknown card is accepted only with an explicit rendered job ID/link;
  // otherwise there is not enough repeated structural evidence.
  if(rows.length===1&&!hasJobRef(rows[0]))continue;
  valid.push({selector,count:rows.length});
 }
 if(valid.length===1)return {...valid[0],mode:'structural',reason:'familia de tarjetas alineadas con evidencia de empleo'};
 return {selector:known,mode:'unrecognized',count:0,reason:valid.length?'familias estructurales ambiguas':'sin evidencia estructural suficiente'};
}
export type CardCandidate={index:number;key:string;company?:string;companySource?:'explicit'|'line';jobRefs?:string[];slot?:string;inView?:boolean;selected?:boolean};
// Accessibility labels decorate titles, but are not part of the actual job title.
export function cleanCardTitle(value:string){
 return value.normalize('NFKC').replace(/^\s*(?:seleccionad[oa]|selected)\s*,\s*/i,'').replace(/\s*\((?:empleo verificado|verified job)\)\s*$/i,'').replace(/\s+/g,' ').trim();
}
export function cardIdentity(card:CardCandidate){const [title,...rest]=card.key.split('\n');return [cleanCardTitle(title),...rest.map(s=>s.trim())].join('\n');}
export function isSelectedCard(card:CardCandidate){return card.selected===true||/^\s*(?:seleccionad[oa]|selected)\s*,/i.test(card.key.split('\n')[0]);}
export function cardSnapshot(selector:string):CardCandidate[]{
 const all=Array.from(document.querySelectorAll<HTMLElement>(selector));
 return all.flatMap((el,index)=>{
  const r=el.getBoundingClientRect();
  const text=el.innerText?.trim()||'';
  const lines=text.split(/\n+/).map(s=>s.trim()).filter(Boolean);
  // The diagnostic shows repeated left-panel DIV buttons and adjacent dismiss controls.
  if(r.width<160||r.height<38||r.left>=innerWidth*.55||r.right>innerWidth*.75||getComputedStyle(el).visibility==='hidden'||lines.length<2||text.length>1200)return [];
  const scrollParent=(()=>{let p=el.parentElement;while(p){if(p.clientHeight>=100&&p.scrollHeight>p.clientHeight+4&&/^(auto|scroll|overlay)$/.test(getComputedStyle(p).overflowY))return p;p=p.parentElement;}return null;})();
  // Allow a short, non-scrolling result list as well. Never include the right detail pane.
  if(scrollParent&&scrollParent.getBoundingClientRect().left>=innerWidth*.55)return [];
  // Read only the rendered card. On the observed layout, title, employer and
  // location occupy separate lines. Prefer a visible, explicit employer label.
  const companyNodes=Array.from(el.querySelectorAll<HTMLElement>('.job-card-container__primary-description, .job-card-container__company-name, .artdeco-entity-lockup__subtitle, a[href*="/company/"]')).filter(h=>h.getClientRects().length>0&&getComputedStyle(h).visibility==='visible');
  const names=[...new Set(companyNodes.map(h=>h.innerText?.trim()).filter(Boolean))];
  const comparable=(s:string)=>s.normalize('NFKC').replace(/^\s*(?:seleccionad[oa]|selected)\s*,\s*/i,'').replace(/\s*\((?:empleo verificado|verified job)\)\s*$/i,'').replace(/\s+/g,' ').trim().toLowerCase();
  const bodyLines=lines.slice(1).filter(s=>comparable(s)!==comparable(lines[0]));
  const company=names.length===1?names[0]:names.length===0&&bodyLines.length>=2?bodyLines[0]:undefined;
  const companySource=names.length===1?'explicit' as const:company?'line' as const:undefined;
  const jobRefs:string[]=[];
  for(const a of el.querySelectorAll<HTMLAnchorElement>('a[href*="/jobs/view/"],a[href*="currentJobId="]'))if(a.getClientRects().length&&getComputedStyle(a).visibility==='visible')jobRefs.push(a.href);
  for(const h of [el,...el.querySelectorAll<HTMLElement>('[data-job-id],[data-occludable-job-id],[data-job-urn],[data-entity-urn],[data-urn]')])if(h.getClientRects().length&&getComputedStyle(h).visibility==='visible')for(const k of ['data-job-id','data-occludable-job-id','data-job-urn','data-entity-urn','data-urn']){const raw=h.getAttribute(k)||'';const id=(k==='data-job-id'||k==='data-occludable-job-id')&&/^\d+$/.test(raw)?raw:raw.match(/^urn:li:(?:fsd_|fs_)?jobPosting:(\d+)$/i)?.[1];if(id)jobRefs.push('/jobs/view/'+id+'/');}
  const bounds=scrollParent?.getBoundingClientRect();
  const slot=bounds?`scroll:${Math.round(r.top-bounds.top+scrollParent!.scrollTop)}:${Math.round(r.left-bounds.left)}`:`document:${Math.round(r.top+window.scrollY)}:${Math.round(r.left+window.scrollX)}`;
  const inView=r.bottom>Math.max(0,bounds?.top??0)+8&&r.top<Math.min(innerHeight,bounds?.bottom??innerHeight)-8;
  const selected=el.getAttribute('aria-selected')==='true'||['true','page'].includes(el.getAttribute('aria-current')||'')||!!el.querySelector('[aria-selected="true"],[aria-current="true"],[aria-current="page"]');
  return [{index,key:lines.slice(0,3).join('\n'),company,companySource,jobRefs,slot,inView,selected}];
 });
}
export function uniqueCardCandidates(rows:CardCandidate[]){
 const counts=new Map<string,number>();for(const r of rows)counts.set(cardIdentity(r),(counts.get(cardIdentity(r))||0)+1);
 return rows.filter(r=>counts.get(cardIdentity(r))===1);
}
export async function activateRenderedCards(opts:{read:()=>Promise<CardCandidate[]>;activate:(card:CardCandidate)=>Promise<string|null|{skip:string}>;guard:()=>void;limit:number;known?:string[];currentId?:()=>string|null;priority?:(card:CardCandidate)=>number;exclude?:(card:CardCandidate)=>boolean}){
 const ids=new Set(opts.known||[]);const attempted=new Set<string>();const failures:string[]=[];
 let count=0;let candidates=0;
 for(;count<opts.limit;){
  opts.guard();const rows=uniqueCardCandidates(await opts.read());opts.guard();
  candidates=Math.max(candidates,rows.length);
  // An already selected, known job does not require a click or consume the budget.
  const current=opts.currentId?.();
  if(current&&ids.has(current)){for(const r of rows)if(isSelectedCard(r))attempted.add(cardIdentity(r));}
  const remaining=rows.filter(r=>!attempted.has(cardIdentity(r))&&!opts.exclude?.(r));
  if(opts.priority)remaining.sort((a,b)=>opts.priority!(a)-opts.priority!(b));
  const next=remaining[0];if(!next)break;
  attempted.add(cardIdentity(next));count++;
  const id=await opts.activate(next);opts.guard();
  if(typeof id==='string'&&id)ids.add(id);else if(id&&typeof id==='object'){failures.push(id.skip);continue;}else{failures.push('selección no confirmada');break;}
 }
 return {ids:[...ids],attempts:count,candidates,failures};
}

// Visible selected-job evidence. The browser tab can lag behind the detail pane.
// The title and employer can themselves contain pipes. When a known title
// is available, match the complete prefix rather than splitting at the first pipe.
export function jobTabParts(pageTitle:string,expected?:string):{title:string;company:string}|null{
 const suffix=/\s*\|\s*LinkedIn\s*$/i;
 if(!suffix.test(pageTitle))return null;
 const body=pageTitle.replace(suffix,'').trim();
 const parts=body.split(/\s*\|\s*/);
 if(parts.length<2)return null;
 const comparable=(s:string)=>cleanCardTitle(s).replace(/\s*\|\s*/g,' | ').toLowerCase();
 if(expected){
  for(let i=1;i<parts.length;i++){
   const title=parts.slice(0,i).join(' | '),company=parts.slice(i).join(' | ');
   if(company&&comparable(title)===comparable(expected))return {title:expected,company};
  }
  return null;
 }
 const company=parts.pop()!,title=parts.join(' | ');
 return title&&company?{title,company}:null;
}
export function selectionEvidence(expected:string,id:string|null,pageTitle:string,detailTitles:string[]){
 const clean=(s:string)=>cleanCardTitle(s).toLowerCase();
 const title=clean(expected);
 if(!id||!/^\d+$/.test(id)||!title)return false;
 const titles=detailTitles.map(clean).filter(Boolean);
 // Prefer the actual detail pane; never override conflicting evidence with a stale tab.
 if(titles.length)return titles.includes(title);
 return !!jobTabParts(pageTitle,expected);
}
export function detailTitleSnapshot(expected:string){
 const clean=(s:string)=>s.replace(/\s+/g,' ').trim();
 const target=clean(expected);
 const els=Array.from(document.querySelectorAll<HTMLElement>('h1,h2,h3,[role="heading"],a,p,span,div'));
 const isRight=(el:HTMLElement)=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=innerWidth*.40&&r.right<=innerWidth+4&&getComputedStyle(el).visibility==='visible';};
 const detailHeading=els.find(el=>isRight(el)&&/^(acerca del empleo|acerca del puesto|sobre el empleo|about the job)$/i.test(clean(el.innerText||'')));
 // Match exact title only in the right pane, above the description heading when present.
 const maxY=detailHeading?.getBoundingClientRect().top??innerHeight;
 const matches=els.filter(el=>{if(!isRight(el))return false;const r=el.getBoundingClientRect();return r.top>=0&&r.top<maxY&&clean(el.innerText||'')===target;});
 // Job-title links and heading elements offer independent evidence if the expected title is absent.
 const explicit=Array.from(document.querySelectorAll<HTMLElement>('.job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, h1, a[href*="/jobs/view/"]')).filter(el=>isRight(el)&&el.getBoundingClientRect().top>=0&&el.getBoundingClientRect().top<maxY).map(el=>clean(el.innerText||'')).filter(t=>t&&t.length<250);
 return [...new Set([...explicit,...matches.map(el=>clean(el.innerText||''))])].slice(0,12);
}

// Browser-side geometry for an ordinary click on the already identified card.
// Reject nested action controls (dismiss, apply, save, external links, etc.).
export function cardClickPoint(root:HTMLElement,titles:string[]){
 const r=root.getBoundingClientRect();
 if(root.matches('a,button,input,select,textarea,summary,[role="link"],[role="checkbox"],[role="menuitem"],[role="switch"]')||!root.matches('li,article,[role="listitem"],[role="option"],div[role="button"],div[tabindex],[data-job-id],[data-occludable-job-id],[data-job-urn]')||r.width<160||r.height<38||r.left>=innerWidth*.55||r.right>innerWidth*.75)return null;
 const clean=(s:string)=>s.replace(/\s+/g,' ').trim();
 const wanted=new Set(titles.map(clean));
 const candidateRects=Array.from(root.querySelectorAll<HTMLElement>('span,p,div,strong')).filter(el=>wanted.has(clean(el.innerText||''))).map(el=>el.getBoundingClientRect()).filter(b=>b.width>0&&b.height>0).sort((a,b)=>a.width*a.height-b.width*b.height);
 const points:{x:number;y:number}[]=[];
 for(const b of candidateRects){points.push({x:b.left+b.width/2,y:b.top+b.height/2});}
 // A card is itself an interactive control. Its non-action interior is a valid target.
 for(const y of [.25,.5,.75])for(const x of [.28,.42,.15,.55])points.push({x:r.left+r.width*x,y:r.top+r.height*y});
 for(const point of points){
  const {x,y}=point;
  if(x<=r.left||x>=r.right||y<=r.top||y>=r.bottom||x<0||y<0||x>=innerWidth||y>=innerHeight)continue;
  const hit=document.elementFromPoint(x,y);
  if(!hit||!root.contains(hit))continue;
  const nearest=hit.closest('a,button,input,select,textarea,summary,[role="button"],[role="link"],[role="checkbox"],[role="menuitem"],[role="switch"],[contenteditable="true"],[tabindex]');
  const action=nearest&&!root.contains(nearest)&&nearest.matches('[tabindex]:not([role]):not(a):not(button):not(input):not(select):not(textarea):not(summary):not([contenteditable="true"])')?null:nearest;
  if(action!==root){
   // Plain list rows can be selectable without role=button. Only their
   // non-action interior, or a single full-size primary DIV button, is safe.
   if(!action){if(root.matches('div[role="button"]'))continue;}
   else {const b=action.getBoundingClientRect();if(!root.contains(action)||!action.matches('div[role="button"],div[tabindex]')||b.width<r.width*.75||b.height<r.height*.6||!wanted.has(clean((action as HTMLElement).innerText.split(/\n+/).map(s=>s.trim()).filter(Boolean)[0]||''))||/descartar|ocultar|dismiss|hide|guardar|save|apply|solicitar/i.test(action.getAttribute('aria-label')||''))continue;}
  }
  const px=x-r.left-root.clientLeft,py=y-r.top-root.clientTop;
  if(px>=0&&py>=0&&px<root.clientWidth&&py<root.clientHeight)return {x:px,y:py};
 }
 return null;
}

// Observe the ordinary browser click, not LinkedIn internals. A capture listener
// records the actual hit before application handlers update the pane. It is
// removed immediately afterwards. No synthetic events or DOM changes.
export type CardClickProof={count:number;trusted:boolean;matched:boolean;url:string};
export function armCardClick(root:HTMLElement,input:{selector:string;index:number;key:string;url:string}){
 const proof:CardClickProof={count:0,trusted:false,matched:false,url:''};
 const listener=(event:MouseEvent)=>{
  proof.count++;proof.trusted=event.isTrusted;proof.url=location.href;
  const hit=event.target instanceof Element?event.target:null;
  const key=(root.innerText||'').split(/\n+/).map(s=>s.trim()).filter(Boolean).slice(0,3).join('\n');
  const nearest=hit?.closest('a,button,input,select,textarea,summary,[role="button"],[role="link"],[role="checkbox"],[role="menuitem"],[role="switch"],[contenteditable="true"],[tabindex]');
  const action=nearest&&!root.contains(nearest)&&nearest.matches('[tabindex]:not([role]):not(a):not(button):not(input):not(select):not(textarea):not(summary):not([contenteditable="true"])')?null:nearest;
  const r=root.getBoundingClientRect(),b=action?.getBoundingClientRect();
  const first=(el:HTMLElement)=>(el.innerText||'').split(/\n+/).map(s=>s.trim()).filter(Boolean)[0]?.replace(/\s+/g,' ').trim();
  const safeHit=action===root||!action&&!root.matches('div[role="button"]')||!!action&&!!b&&root.contains(action)&&action.matches('div[role="button"],div[tabindex]')&&b.width>=r.width*.75&&b.height>=r.height*.6&&first(action as HTMLElement)===first(root)&&!/descartar|ocultar|dismiss|hide|guardar|save|apply|solicitar/i.test(action.getAttribute('aria-label')||'');
  proof.matched=!!hit&&root.isConnected&&event.composedPath().includes(root)&&root.contains(hit)&&document.querySelectorAll(input.selector)[input.index]===root&&key===input.key&&location.href===input.url&&safeHit;
 };
 document.addEventListener('click',listener,true);
 return {finish:()=>{document.removeEventListener('click',listener,true);return {...proof};}};
}
