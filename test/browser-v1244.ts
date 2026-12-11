// Real report samples, synthetic wrapper hierarchy and IDs. No live LinkedIn.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {discoverSemanticCards} from '../src/sources/linkedin-semantic.ts';
import {cardSnapshot,cleanCardTitle,detailTitleSnapshot,type CardCandidate} from '../src/sources/linkedin-cards.ts';
import {activateFullCard} from '../src/sources/linkedin-selection.ts';
import {identifyPage,currentSelectionEvidence} from '../src/sources/linkedin-identification.ts';
import {resultSnapshot} from '../src/sources/linkedin-scroll.ts';
import {jobId} from '../src/sources/linkedin-browser.ts';
import {searchContext} from '../src/sources/linkedin-pagination.ts';
import {excludedCompany} from '../src/excluded-companies.ts';
const fixtures=JSON.parse(readFileSync(new URL('./fixtures-v1244-viewed.json',import.meta.url),'utf8'));
const {chromium}=await import(process.env.PLAYWRIGHT_TEST_MODULE||'playwright');
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}: {})});
const wait=async(ms:number)=>new Promise<void>(r=>setTimeout(r,Math.min(ms,20)));
const translate=(url:string)=>url.replace('about:blank#','https://www.linkedin.com/jobs/search-results/?');
const localId=(url:string)=>jobId(translate(url));
const norm=(s:string)=>cleanCardTitle(s).toLowerCase();
const makeRows=(fixture:any)=>fixture.rows.map((r:any,i:number)=>({lines:r.sample,strong:r.strong,title:cleanCardTitle(r.sample[0]),company:r.sample.slice(1).find((s:string)=>norm(s)!==norm(r.sample[0])),id:String(9100000000+i)}));
const excluded=JSON.parse(readFileSync(new URL('../config/excluded-companies.json',import.meta.url),'utf8'));
const style=`<style>body{margin:0;display:flex}.list{width:470px;height:650px;overflow:auto;padding:8px}.wrap{width:440px}.row{box-sizing:border-box;width:440px;min-height:112px;border:1px solid gray;padding:10px;position:relative}.row button{position:absolute;right:5px;top:5px}.right{margin-left:90px;width:600px;height:650px;overflow:auto}</style>`;
try{
 for(const fixture of fixtures.pages){
  const mixed=true,rows=makeRows(fixture);
  const p=await browser.newPage({viewport:{width:1366,height:900}});
  await p.setContent(`<!doctype html>${style}<div class=list tabindex="0"><div>51 resultados</div><div class=results></div><button>Siguiente</button></div><div class=right><h1></h1><p></p><h2>Acerca del empleo</h2></div><script>
  const rows=${JSON.stringify(rows)},mixed=${mixed};window.clicks=[];window.dismiss=0;
  function select(i){const c=rows[i];location.hash='currentJobId='+c.id+'&keywords=fixture&start=0&f_TPR=r86400';document.title=c.title+' | '+c.company+' | LinkedIn';document.querySelector('.right h1').innerText=c.title;document.querySelector('.right p').innerText=c.company;}
  rows.forEach((c,i)=>{const wrap=document.createElement('div');wrap.className='wrap arbitrary-'+i;const parent=document.createElement('div');if(i===0){const extra=document.createElement('div');extra.append(parent);wrap.append(extra);}else wrap.append(parent);const el=document.createElement('div');el.className='row unknown-'+i;el.setAttribute('role','button');if(i%2===0)el.tabIndex=0;const content=document.createElement('div');c.lines.forEach(s=>{const line=document.createElement('div');line.innerText=s;content.append(line)});el.append(content);if(c.strong){const b=document.createElement('button');b.setAttribute('aria-label','Descartar empleo');b.innerText='X';b.addEventListener('click',e=>{e.stopPropagation();window.dismiss++});el.append(b);}el.addEventListener('click',()=>{window.clicks.push(i);select(i);el.style.minHeight='104px';});parent.append(el);document.querySelector('.results').append(wrap);});select(0);
  </script>`);
  const discover=()=>p.evaluate(discoverSemanticCards,{expected:fixture.expected});
  if(process.env.BASELINE_DETECTOR){const old=(await import(process.env.BASELINE_DETECTOR)).discoverSemanticCards;const before=await p.evaluate(old,{expected:fixture.expected});assert.equal(before.mode,'unrecognized');assert.ok(before.diagnostics.some((x:any)=>x.count===25&&x.exact&&x.aligned&&x.textOK&&x.coherent&&!x.sufficient));console.log(`1.2.43: ${fixture.query} ${fixture.page}, 25 candidatas, 0 aceptadas.`);}
  const d=await discover();assert.equal(d.mode,'semantic',JSON.stringify(d));assert.equal(d.count,25);assert.equal(d.evidence.strong,fixture.rows.filter((r:any)=>r.strong).length);assert.equal(d.evidence.any,25);assert.ok(!/unknown-|arbitrary-|aox/.test(d.selector));
  const selector=d.selector;
  // All classes change, but the semantic selector and result identities remain.
  await p.evaluate(()=>document.querySelectorAll<HTMLElement>('.wrap,.row').forEach((el,i)=>{el.className=el.classList.contains('wrap')?'wrap changed-'+i:'row changed-'+i;}));
  assert.equal((await discover()).selector,selector);
  const read=()=>p.evaluate(cardSnapshot,selector) as Promise<CardCandidate[]>;
  const initial=await read();assert.equal(initial.length,25);initial.forEach((c,i)=>{assert.equal(cleanCardTitle(c.key.split('\n')[0]),rows[i].title);assert.equal(c.company,rows[i].company);});
  const context=(url:string,id?:string)=>searchContext(translate(url),0,id);const guard=()=>{};const check=async()=>{assert.ok(context(p.url()));};const records:any[]=[];
  const exclude=(c:CardCandidate)=>excludedCompany(c.company,excluded);
  const result=await identifyPage({read,expected:25,guard,parse:jobId,exclude,wait:()=>wait(20),scroll:action=>p.evaluate(resultSnapshot,{advance:action==='advance',reset:action==='reset',cardSelector:selector}),selectedId:async c=>{const id=localId(p.url()),title=cleanCardTitle(c.key.split('\n')[0]);return currentSelectionEvidence(c,await read(),id,await p.title(),await p.evaluate(detailTitleSnapshot,title))?id:null;},activate:async(card,observed)=>{const record:any={};records.push(record);return activateFullCard({page:p,selector,card,observed,expected:25,guard,check,take:()=>true,wait,delayMs:0,idFromUrl:localId,context,exclude,isBlocked:()=>false,record});}});
  assert.equal(result.complete,true,JSON.stringify({result,records},null,2));assert.equal(result.candidates,25);const expectedExcluded=rows.filter((r:any)=>excludedCompany(r.company,excluded)).length;assert.equal(result.identified,25-expectedExcluded);assert.equal(result.excluded,expectedExcluded);assert.equal(result.unresolved,0);assert.equal(result.missing,0);
  for(const [i,row] of result.cards.entries())if(row.status==='identified')assert.equal(row.id,rows[i].id);
  assert.ok(records.every(x=>x.clickProof?.trusted&&x.clickProof?.matched));assert.equal(await p.evaluate(()=>(window as any).dismiss),0);
  console.log(`${fixture.query} página ${fixture.page}: 25/25 detectadas; ${result.identified} IDs correctos + ${result.excluded} exclusiones; 0 sin resolver; ${records.length} clics verificados.`);await p.close();
 }
 const p=await browser.newPage({viewport:{width:1366,height:900}});
 const list=(n:number,strong:boolean)=>`<div class=results>${Array.from({length:n},(_,i)=>`<div class=wrap><div><div role=button tabindex=0 class=row>Oferta ${i}<br>Empresa<br>Buenos Aires${strong?'<br>Hace 2 horas':''}</div></div></div>`).join('')}</div>`;
 await p.setContent(style+`<div class=list>${list(4,true)}${list(4,true)}</div>`);assert.equal((await p.evaluate(discoverSemanticCards,{expected:8})).mode,'unrecognized');
 await p.setContent(style+`<div class=list>${list(4,false)}</div>`);{const failed=await p.evaluate(discoverSemanticCards,{expected:4});assert.equal(failed.mode,'unrecognized');assert.equal(failed.candidateTree?.length,4);assert.ok(failed.candidateTree?.every((x:any)=>x.ancestry.length>=4));}
 await p.setContent(style+`<div style="margin-left:800px">${list(4,true)}</div>`);assert.equal((await p.evaluate(discoverSemanticCards,{expected:4})).mode,'unrecognized');
 const sparse=(n:number,signals:number,viewed:boolean)=>`<div class=results>${Array.from({length:n},(_,i)=>`<div class=wrap><div><div role=button tabindex=0 class=row>Oferta ${i}<br>Empresa<br>${viewed?'Avellaneda':'Buenos Aires'}${i<signals?'<br>Hace 2 horas':viewed?'<br>Visto':''}</div></div></div>`).join('')}</div>`;
 await p.setContent(style+`<div class=list>${sparse(25,7,true)}</div>`);assert.equal((await p.evaluate(discoverSemanticCards,{expected:25})).count,25);
 assert.equal((await p.evaluate(discoverSemanticCards,{expected:24})).mode,'unrecognized');
 assert.equal((await p.evaluate(discoverSemanticCards,{expected:null})).mode,'unrecognized');
 await p.setContent(style+`<div class=list>${sparse(25,6,true)}</div>`);assert.equal((await p.evaluate(discoverSemanticCards,{expected:25})).mode,'unrecognized');
 await p.setContent(style+`<div class=list>${sparse(25,0,true)}</div>`);assert.equal((await p.evaluate(discoverSemanticCards,{expected:25})).mode,'unrecognized');
 await p.setContent(style+`<div class=list>${sparse(25,7,true).replaceAll('<br>Visto','').replaceAll('Oferta ','Visto ')}</div>`);assert.equal((await p.evaluate(discoverSemanticCards,{expected:25})).mode,'unrecognized');
 console.log('Negativos: listas ambiguas, sin evidencia fuerte, conteo incompleto/desconocido, señal en título y panel derecho rechazados; umbral contextual 7/25 comprobado.');await p.close();
}finally{await browser.close();}
