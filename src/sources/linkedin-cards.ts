// Fallback for rendered, keyboard-accessible job cards without href or job ID.
// Only ordinary UI selection; no private APIs, hidden data or restriction bypass.
// Recognize only the two observed rendered card signatures, not arbitrary
// role=button elements (which may be unrelated actions). The December 7
// diagnostic confirms a second class family. Keep the old family too.
export const cardSelector=[
 'div[role="button"][tabindex].i5rg3i.i5rf1e.i5rh85.i5rko2.i5rko1',
 'div[role="button"][tabindex].juqg3i.juqf1e.juqh85.juqko3.juqko2',
].join(', ');
export type CardCandidate={index:number;key:string;company?:string;companySource?:'explicit'|'line';jobRefs?:string[]};
// Accessibility labels decorate titles, but are not part of the actual job title.
export function cleanCardTitle(value:string){
 return value.normalize('NFKC').replace(/^\s*(?:seleccionad[oa]|selected)\s*,\s*/i,'').replace(/\s*\((?:empleo verificado|verified job)\)\s*$/i,'').replace(/\s+/g,' ').trim();
}
export function cardIdentity(card:CardCandidate){const [title,...rest]=card.key.split('\n');return [cleanCardTitle(title),...rest.map(s=>s.trim())].join('\n');}
export function isSelectedCard(card:CardCandidate){return /^\s*(?:seleccionad[oa]|selected)\s*,/i.test(card.key.split('\n')[0]);}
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
  for(const h of [el,...el.querySelectorAll<HTMLElement>('[data-job-id],[data-occludable-job-id]')])if(h.getClientRects().length&&getComputedStyle(h).visibility==='visible')for(const k of ['data-job-id','data-occludable-job-id']){const id=h.getAttribute(k);if(id&&/^\d+$/.test(id))jobRefs.push('/jobs/view/'+id+'/');}
  return [{index,key:lines.slice(0,3).join('\n'),company,companySource,jobRefs}];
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
export function selectionEvidence(expected:string,id:string|null,pageTitle:string,detailTitles:string[]){
 const clean=(s:string)=>cleanCardTitle(s).toLowerCase();
 const title=clean(expected);
 if(!id||!/^\d+$/.test(id)||!title)return false;
 const titles=detailTitles.map(clean).filter(Boolean);
 // Prefer the actual detail pane; never override conflicting evidence with a stale tab.
 if(titles.length)return titles.includes(title);
 const parts=pageTitle.split(/\s*\|\s*/);
 return parts.length>=3&&clean(parts[0])===title;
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
 if(root.tagName!=='DIV'||root.getAttribute('role')!=='button'||!root.hasAttribute('tabindex')||r.width<160||r.height<38||r.left>=innerWidth*.55||r.right>innerWidth*.75)return null;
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
  if(hit.closest('a,button,input,select,textarea,[role="button"],[role="link"],[role="checkbox"],[role="menuitem"],[contenteditable="true"]')!==root)continue;
  const px=x-r.left-root.clientLeft,py=y-r.top-root.clientTop;
  if(px>=0&&py>=0&&px<root.clientWidth&&py<root.clientHeight)return {x:px,y:py};
 }
 return null;
}
