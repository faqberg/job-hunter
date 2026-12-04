// Normal rendered search navigation only. A page count is not a guarantee of coverage.
export function resultCount(text:string):number|null {
 const lines=text.split(/\n+/).map(x=>x.trim()).filter(Boolean);
 for(const line of lines.slice(0,100)){
  if(/^(?:acerca del empleo|about the job)$/i.test(line))break;
  const m=line.match(/^(?:(?:aproximadamente|about|más de|over)\s+)?([\d.,\s]+)\+?\s+(?:resultados?|results?|empleos?|jobs?)$/i);
  if(m){const n=Number(m[1].replace(/[^\d]/g,''));if(Number.isSafeInteger(n)&&n>=0)return n;}
 }
 return null;
}
export function pageCount(total:number|null,cap:number){return total===null?null:Math.min(cap,Math.max(1,Math.ceil(total/25)));}
export function pageQuota(remaining:number,remainingPages:number){return Math.max(0,Math.ceil(remaining/Math.max(1,remainingPages)));}
export function searchContext(url:string,page?:number,id?:string){
 try{const u=new URL(url);if(u.origin!=='https://www.linkedin.com'||!/^\/jobs\/(?:search|search-results)\/?$/.test(u.pathname)||u.searchParams.getAll('f_TPR').length!==1||u.searchParams.get('f_TPR')!=='r86400')return false;
 if(page!==undefined){const offset=u.searchParams.get('start');if(page===0?(offset!==null&&offset!=='0'):offset!==String(page*25))return false;}
 if(id!==undefined&&u.searchParams.get('currentJobId')!==id)return false;
 return true;}catch{return false;}
}
export function paginationControls(){
 const controls=Array.from(document.querySelectorAll<HTMLElement>('button,a,[role="button"]'));
 const active=(el:HTMLElement)=>!!el.getClientRects().length&&getComputedStyle(el).visibility==='visible'&&!el.hasAttribute('disabled')&&el.getAttribute('aria-disabled')!=='true';
 const names=controls.filter(active).map(el=>(el.getAttribute('aria-label')||el.innerText||'').trim());
 return {next:names.some(s=>/^(?:siguiente|página siguiente|ir a la página siguiente|next|next page|go to next page)$/i.test(s)),pageButtons:names.filter(s=>/^(?:(?:ir a (?:la )?)?página|(?:go to )?page)\s+\d+$/i.test(s)).slice(0,30)};
}

// A reported count takes precedence over generic "Next" controls elsewhere in the UI.
export function plannedPages(total:number|null,cap:number,currentPage:number,nextVisible:boolean){
 const count=pageCount(total,cap);
 return count===null?Math.min(cap,currentPage+(nextVisible?1:0)):count;
}
export function emptyPageReason(text:string,page:number,total:number|null){
 if(page>1&&total!==null&&(page-1)*25>=total)return 'página fuera del total informado';
 if(/no (?:matching |available )?(?:jobs|results)|no (?:se encontraron|encontramos|hay) (?:empleos|resultados)|0 (?:results|resultados)|ningún (?:empleo|resultado)|no jobs found/i.test(text))return 'sin resultados en la página';
 return 'sin tarjetas reconocibles: cobertura parcial';
}
