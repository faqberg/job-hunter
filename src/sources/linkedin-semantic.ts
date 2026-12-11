// Browser-side discovery from rendered UI only. No fixed generated CSS classes,
// DOM mutation, hidden state, or private endpoints. A page-local CSS path is
// derived from the common list ancestor and repeated semantic descendant paths.
export function discoverSemanticCards(input:{expected:number|null}){
 const expected=input.expected;
 const base='li,[role="listitem"],[role="option"],div[role="button"],div[tabindex],article,[data-job-id],[data-occludable-job-id],[data-job-urn]';
 const normalize=(s:string)=>s.normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
 const lines=(el:HTMLElement)=>(el.innerText||'').split(/\n+/).map(s=>s.trim()).filter(Boolean);
 const shown=(el:HTMLElement)=>el.getClientRects().length>0&&getComputedStyle(el).visibility==='visible';
 const bounds=(el:HTMLElement)=>{const r=el.getBoundingClientRect();return shown(el)&&r.width>=160&&r.height>=38&&r.left>=-4&&r.left<innerWidth*.55&&r.right<=innerWidth*.75;};
 const scrollParent=(el:HTMLElement)=>{for(let p=el.parentElement;p&&p!==document.body;p=p.parentElement){if(p.clientHeight>=100&&p.scrollHeight>p.clientHeight+4&&/^(auto|scroll|overlay)$/.test(getComputedStyle(p).overflowY))return p;}return null;};
 const explicit=(el:HTMLElement)=>[el,...el.querySelectorAll<HTMLElement>('a[href*="/jobs/view/"],a[href*="currentJobId="],[data-job-id],[data-occludable-job-id],[data-job-urn],[data-entity-urn],[data-urn]')].some(n=>{
  if(!shown(n))return false;
  if(n.tagName==='A'){try{const u=new URL(n.getAttribute('href')||'',location.href);if(u.origin===location.origin&&(/^\/jobs\/view\/(?:[^/]*-)?\d+\/?$/.test(u.pathname)||(/^\/jobs\/(?:search-results|search|collections)(?:\/|$)/.test(u.pathname)&&/^\d+$/.test(u.searchParams.get('currentJobId')||''))))return true;}catch{}}
  return ['data-job-id','data-occludable-job-id'].some(k=>/^\d+$/.test(n.getAttribute(k)||''))||['data-job-urn','data-entity-urn','data-urn'].some(k=>/^urn:li:(?:fsd_|fs_)?jobPosting:\d+$/i.test(n.getAttribute(k)||''));
 });
 const cues=(el:HTMLElement)=>{
  const text=normalize(el.innerText||'');const title=normalize(lines(el)[0]||'').replace(/^(?:seleccionad[oa]|selected)\s*,\s*/,'').replace(/\s*\((?:empleo verificado|verified job)\)$/,'');
  const controls=Array.from(el.querySelectorAll<HTMLElement>('button[aria-label],[role="button"][aria-label]'));
  const sibling=el.nextElementSibling as HTMLElement|null;if(sibling?.matches('button[aria-label]'))controls.push(sibling);
  const dismiss=controls.some(b=>{const label=normalize(b.getAttribute('aria-label')||'');return shown(b)&&/^(?:descartar|ocultar|dismiss|hide|no me interesa|not interested)\b/.test(label)&&(/\b(?:empleo|puesto|oferta|resultado|job|position|listing|result)\b/.test(label)||title.length>=5&&label.includes(title));});
  const posting=/\b(?:hace\s+(?:\d+|un[ao]?)\s+(?:minutos?|horas?|d[ií]as?|semanas?)|(?:\d+|an?)\s+(?:minutes?|hours?|days?|weeks?)\s+ago|solicitud sencilla|easy apply|empleo verificado|verified job|solicitud enviada|actively recruiting|evaluando solicitudes|reposted|publicado de nuevo)\b/i.test(text);
  const modality=/\b(?:presencial|h[ií]brido|remoto|remote|hybrid|on.site|on.site work)\b/i.test(text);
  const geography=/\b(?:argentina|buenos aires|caba|amba|capital federal|gran buenos aires)\b/i.test(text);
  // LinkedIn replaces posting age with a standalone viewed/saved status
  // after a visit. Treat it as weak metadata, not an explicit job ID or
  // strong posting cue. Never match it inside a title or employer name.
  const status=lines(el).slice(3).some(line=>/^(?:visto|viewed|guardado|saved|solicitud enviada|applied)$/i.test(normalize(line)));
  const ref=explicit(el);return {ref,dismiss,posting,modality,geography,status,strong:ref||dismiss||posting,any:ref||dismiss||posting||modality||geography||status};
 };
 const shape=(el:HTMLElement)=>{const tag=el.tagName.toLowerCase();if(tag==='li'||tag==='article')return tag;const role=el.getAttribute('role');if(role&&['button','listitem','option'].includes(role))return `${tag}[role="${role}"]`;if(el.hasAttribute('data-job-id'))return `${tag}[data-job-id]`;if(el.hasAttribute('data-occludable-job-id'))return `${tag}[data-occludable-job-id]`;if(el.hasAttribute('data-job-urn'))return `${tag}[data-job-urn]`;return `${tag}[tabindex]`;};
 const path=(el:HTMLElement)=>{const parts:string[]=[];for(let n:HTMLElement|null=el;n&&n!==document.body;n=n.parentElement){if(!n.parentElement)return '';parts.unshift(`${n.tagName.toLowerCase()}:nth-child(${Array.from(n.parentElement.children).indexOf(n)+1})`);}return ['body',...parts].join(' > ');};
 // Cards need not be direct siblings: each result can be inside its own
 // unlabelled wrapper(s). Group by a common ancestor and a relative semantic
 // path, requiring a different immediate branch for each result. This avoids
 // merging two independent lists under a shared outer container.
 const parents=new Map<HTMLElement,Map<HTMLElement,{branch:HTMLElement;relative:string;depth:number}>>();
 for(const el of document.querySelectorAll<HTMLElement>(base)){
  if(!el.parentElement||!bounds(el)||el.matches('a,button,input,select,textarea,summary,[role="link"],[role="checkbox"],[role="menuitem"],[role="switch"]'))continue;
  let branch=el,relative=shape(el);
  for(let depth=1;depth<=10;depth++){
   const parent=branch.parentElement;if(!parent||parent===document.body||parent===document.documentElement)break;
   const pr=parent.getBoundingClientRect();if(pr.left>=innerWidth*.55||pr.width>=innerWidth*.85)break;
   const group=parents.get(parent)||new Map();group.set(el,{branch,relative,depth});parents.set(parent,group);
   // Only ordinary tag names for wrappers; no generated classes or IDs.
   relative=parent.tagName.toLowerCase()+' > '+relative;branch=parent;
  }
 }
 const candidates:{selector:string;count:number;score:number;rows:HTMLElement[];strong:number;any:number;tag:string}[]=[];
 const diagnostics:any[]=[];
 const cueCache=new Map<HTMLElement,ReturnType<typeof cues>>();
 const signalFor=(el:HTMLElement)=>{let c=cueCache.get(el);if(!c){c=cues(el);cueCache.set(el,c);}return c;};
 for(const [parent,entries] of parents){
  const nodes=[...entries.keys()];
  if(parent===document.body||parent===document.documentElement)continue;
  const pr=parent.getBoundingClientRect();if(pr.left>=innerWidth*.55||pr.width>=innerWidth*.85)continue;
  // Include mixed semantic shapes in the same sibling list, never unrelated
  // buttons elsewhere. Validate every match of the generated selector.
  const groups=new Map<string,HTMLElement[]>();for(const el of nodes){const k=entries.get(el)!.relative;const a=groups.get(k)||[];a.push(el);groups.set(k,a);}
  const variants=[...groups.values()];if(groups.size>1)variants.push(nodes);
  for(const rows of variants){
   const branches=new Set(rows.map(el=>entries.get(el)!.branch));
   const nested=rows.some(el=>entries.get(el)!.depth>1);
   if(branches.size!==rows.length||nested&&rows.length<2)continue;
   const types=[...new Set(rows.map(shape))];const relative=[...new Set(rows.map(el=>entries.get(el)!.relative))];
   const prefix=path(parent);const selector=relative.map(r=>prefix+' > '+r).join(', ');
   const matches=Array.from(document.querySelectorAll<HTMLElement>(selector));
   if(matches.length!==rows.length||matches.some(el=>!rows.includes(el)))continue;
   const ordered=[...rows].sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top);const rects=ordered.map(el=>el.getBoundingClientRect());
   const aligned=rects.every((r,i)=>Math.abs(r.left-rects[0].left)<=24&&Math.abs(r.width-rects[0].width)<=40&&(!i||r.top>=rects[i-1].bottom-4));
   const textOK=rows.every(el=>{const l=lines(el);return l.length>=3&&l[0].length>=2&&l[0].length<=250&&l[1].length<=200&&(el.innerText||'').length<=1200;});
   const signals=rows.map(signalFor);const strong=signals.filter(x=>x.strong).length,any=signals.filter(x=>x.any).length,status=signals.filter(x=>x.status).length;
   const list=rows.every(el=>el.matches('li,[role="listitem"],[role="option"],article'));
   const scroll=scrollParent(rows[0]);const coherent=rows.every(el=>scrollParent(el)===scroll)&&(!scroll||scroll.getBoundingClientRect().left<innerWidth*.55);
   const exact=expected!==null&&expected>0&&rows.length===expected;
   // Count is corroboration, never the only evidence. For a plain list of
   // unlabelled rows require posting/geo/modality cues across the list.
   // A complete, coherent scrolling list is independent corroboration.
   // Viewed cards often lack posting age. Accept the whole exact list when
   // at least a quarter still have strong job cues and every row has metadata.
   // Do not relax incomplete lists, single rows, or uncorroborated lists.
   const contextual=rows.length>=2&&exact&&!!scroll&&any===rows.length&&strong>=Math.ceil(rows.length*.25);
   const sufficient=rows.length===1?signals[0].ref||exact&&signals[0].strong:strong===rows.length||list&&exact&&any===rows.length&&strong>=Math.max(1,Math.ceil(rows.length*.25))||exact&&any===rows.length&&strong>=Math.ceil(rows.length*.5)||contextual;
   if(diagnostics.length<100)diagnostics.push({tag:types.join(','),relative,depth:Math.max(...rows.map(el=>entries.get(el)!.depth)),branches:branches.size,parentTag:parent.tagName,ancestorTags:(()=>{const tags:string[]=[];for(let n:HTMLElement|null=parent;n&&tags.length<12;n=n.parentElement)tags.push(n.tagName);return tags;})(),count:rows.length,aligned,textOK,strong,any,status,coherent,exact,contextual,sufficient,sample:lines(rows[0]).slice(0,4).map(s=>s.slice(0,180)),children:Array.from(rows[0].children).slice(0,8).map(n=>({tag:n.tagName,role:n.getAttribute('role'),tabindex:n.hasAttribute('tabindex'),attributes:n.getAttributeNames().filter(k=>k.startsWith('data-')||['aria-label','aria-selected','aria-current','role','tabindex'].includes(k))}))});
   if(!aligned||!textOK||!coherent||!sufficient||rows.length>Math.max(26,(expected??25)+1))continue;
   candidates.push({selector,count:rows.length,score:(exact?100:0)+rows.length*4+strong*2+(list?12:0)+(scroll?8:0),rows,strong,any,tag:types.join(',')});
  }
 }
 candidates.sort((a,b)=>b.score-a.score);
 const best=candidates[0];
 // Nested variants of the same rows are not competing lists. Disjoint
 // credible lists are ambiguous: do not choose one just by its score.
 const sameList=(a:HTMLElement[],b:HTMLElement[])=>a.length===b.length&&a.every(x=>b.some(y=>x===y||x.contains(y)||y.contains(x)));
 const ambiguous=!!best&&candidates.some(c=>c!==best&&!sameList(best.rows,c.rows)&&!c.rows.every(x=>best.rows.some(y=>y===x||y.contains(x)||x.contains(y))));
 if(best&&!ambiguous)return {selector:best.selector,mode:'semantic',count:best.count,reason:'lista repetida validada por estructura y señales de empleo',evidence:{shape:best.tag,strong:best.strong,any:best.any,expected},diagnostics};
 // On failure preserve actual candidate ancestry and geometry for diagnosis.
 // No full HTML, cookies, tracking URLs, private application state or account data.
 const candidateTree=Array.from(document.querySelectorAll<HTMLElement>(base)).filter(bounds).slice(0,60).map(el=>{
  const ancestry=[];for(let n:HTMLElement|null=el;n&&n!==document.body&&ancestry.length<12;n=n.parentElement){
   const r=n.getBoundingClientRect();ancestry.push({tag:n.tagName,role:n.getAttribute('role'),tabindex:n.hasAttribute('tabindex'),index:n.parentElement?Array.from(n.parentElement.children).indexOf(n):-1,children:n.children.length,rect:[r.left,r.top,r.width,r.height].map(Math.round)});
  }
  return {ancestry,signals:signalFor(el),lineCount:lines(el).length};
 });
 return {selector:'body > :not(*)',mode:'unrecognized',count:0,reason:ambiguous?'listas de empleo ambiguas':'sin lista semántica suficientemente corroborada',diagnostics,ambiguous,candidateTree};
}
