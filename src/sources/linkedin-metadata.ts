// DOM-only extraction, scoped to the selected listing. No hidden data or network APIs.
export function visibleMetadata({id,title,company}:{id:string,title:string,company:string}) {
 if(!title.trim()||!company.trim())return {dateText:'',datetime:'',location:'',modality:'',metadataSource:'título o empresa no confirmados',metadataCandidates:0};
 const clean=(s:string)=>s.replace(/\s+/g,' ').trim();
 const visible=(el:Element)=>{const h=el as HTMLElement;return !!(h.offsetWidth||h.offsetHeight||h.getClientRects().length)&&getComputedStyle(h).visibility!=='hidden';};
 const text=(el:Element)=> (el as HTMLElement).innerText?.trim()||'';
 const date=/(?:\bhace\s+\d+\s*(?:minutos?|horas?|segundos?|d[ií]as?|semanas?|mes(?:es)?|min|h)\b|\b\d+\s*(?:minutes?|hours?|seconds?|days?|weeks?|months?|min|h)\s+ago\b)/gi;
 const idOf=(a:Element)=>{try{const u=new URL(a.getAttribute('href')||'',location.href);if(u.origin!==location.origin)return '';return u.pathname.match(/^\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/)?.[1]||u.searchParams.get('currentJobId')||'';}catch{return '';}};
 const anchors=Array.from(document.querySelectorAll('a[href]')).filter(visible);
 const selected=anchors.filter(a=>idOf(a)===id);
 const exact=Array.from(document.querySelectorAll('h1,h2,h3,h4,[role="heading"],a,span,p,div')).filter(e=>visible(e)&&clean(text(e))===clean(title)&&!Array.from(e.children).some(ch=>clean(text(ch))===clean(title)));
 const candidates:{text:string,datetime:string,source:string}[]=[];
 const seen=new Set<Element>();
 for(const seed of [...selected,...exact]){
  for(let e:Element|null=seed,n=0;e&&n<9;n++,e=e.parentElement){
   if(seen.has(e))continue;seen.add(e);
   const t=text(e);if(!t||t.length>1000)break;
   if(!clean(t).includes(clean(title))||!clean(t).includes(clean(company)))continue;
   if(/(?:^|\n)\s*(?:acerca del empleo|about the job|acerca de la empresa)\s*(?:\n|$)/i.test(t))break;
   const ids=new Set(Array.from(e.querySelectorAll('a[href]')).map(idOf).filter(Boolean));
   if([...ids].some(x=>x!==id))break;
   const matches=Array.from(t.matchAll(date));
   const times=Array.from(e.querySelectorAll('time[datetime]')).filter(visible);
   if(matches.length>1||times.length>1)break;
   if(matches.length===1||times.length===1){
    candidates.push({text:t,datetime:times[0]?.getAttribute('datetime')||'',source:selected.includes(seed)?'tarjeta vinculada al ID':'encabezado por título y empresa'});break;
   }
  }
 }
 // Prefer a card explicitly tied to the selected job ID, otherwise a matching title/company header.
 const values=candidates.map(c=>({c,match:Array.from(c.text.matchAll(date))[0]?.[0]||''}));
 const linked=values.filter(v=>v.c.source==='tarjeta vinculada al ID');
 const pool=linked.length?linked:values;
 const unique=new Set(pool.map(v=>clean(v.match)+'|'+v.c.datetime));
 if(unique.size>1)return {dateText:'',datetime:'',location:'',modality:'',metadataSource:'fechas ambiguas',metadataCandidates:candidates.length};
 const chosen=pool[0];
 if(!chosen)return {dateText:'',datetime:'',location:'',modality:'',metadataSource:'sin encabezado verificable',metadataCandidates:0};
 const {c,match}=chosen;
 // When the selected card has no explicit date elsewhere, its visible relative date is sufficient.
 // Do not confuse an applicant count, promotion or recommendation with a timestamp.
 const line=c.text.split(/\n+/).map(s=>s.trim()).find(s=>match&&s.includes(match))||'';
 const before=match?line.slice(0,line.indexOf(match)).replace(/[·•|\s]+$/g,'').trim():'';
 const lines=c.text.split(/\n+/).map(s=>s.trim()).filter(Boolean);
 const place=/(?:argentina|buenos aires|\bcaba\b|capital federal|\bamba\b|latam|latinoam[eé]rica|am[eé]rica latina|latin america|remot[oa]|h[ií]brid[oa]|presencial)/i;
 const possible=before&&place.test(before)?before:lines.find(l=>place.test(l)&&l.length<180&&!l.includes(title)&&!l.includes(company)&&!Array.from(l.matchAll(date)).length)||'';
 const modality=/(?:h[ií]brid[oa]|hybrid)/i.test(possible)?'hybrid':/(?:remot[oa]|remote)/i.test(possible)?'remote':/(?:presencial|onsite|on-site)/i.test(possible)?'onsite':'';
 return {dateText:match?c.text:'',datetime:c.datetime,location:possible,modality,metadataSource:c.source,metadataCandidates:candidates.length};
}

// Explicit geographic text in the description, never assume the search location equals eligibility.
export function descriptionMetadata(description:string){
 const lines=description.split(/\n+/).map(s=>s.trim()).filter(Boolean);
 const geography=/(?:argentina|buenos aires|\bcaba\b|capital federal|\bamba\b|latam|latinoam[eé]rica|am[eé]rica latina|latin america)/i;
 const modalityPattern=/\b(h[ií]brid[oa]s?|hybrid|remot[oa]s?|remote|presencial|onsite|on-site)\b/i;
 const candidates=lines.filter(l=>l.length<=220&&geography.test(l)&&(/ubicaci[oó]n|modalidad|\bsite\b|\blocation\b|\bbased in\b/i.test(l)||modalityPattern.test(l)));
 const location=candidates[0]||'';const m=location.match(modalityPattern)?.[1]||'';
 return {location,modality:/h[ií]brid|hybrid/i.test(m)?'hybrid':/remot/i.test(m)?'remote':m?'onsite':''};
}
