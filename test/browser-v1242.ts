// Offline Chromium: structure and counts from Dec 11 coverage, synthetic
// content/IDs/handlers because the report does not contain the actual DOM.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {discoverSemanticCards} from '../src/sources/linkedin-semantic.ts';
import {cardSnapshot,cardSelector,cleanCardTitle,detailTitleSnapshot,armCardClick,type CardCandidate} from '../src/sources/linkedin-cards.ts';
import {activateFullCard} from '../src/sources/linkedin-selection.ts';
import {identifyPage,currentSelectionEvidence} from '../src/sources/linkedin-identification.ts';
import {resultSnapshot} from '../src/sources/linkedin-scroll.ts';
import {jobId} from '../src/sources/linkedin-browser.ts';
import {searchContext} from '../src/sources/linkedin-pagination.ts';
const {chromium}=await import(process.env.PLAYWRIGHT_TEST_MODULE||'playwright');
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}: {})});
const fixture=JSON.parse(readFileSync(new URL('./fixtures-v1242-structure.json',import.meta.url),'utf8'));
const wait=async(ms:number)=>new Promise<void>(r=>setTimeout(r,Math.min(ms,20)));
const translate=(url:string)=>url.replace('about:blank#','https://www.linkedin.com/jobs/search-results/?');
const localId=(url:string)=>jobId(translate(url));
try{
 for(const [k,layout] of [...fixture.pages.map((x:any)=>({count:x.expected,kind:'li',classes:x.repeatedClass,expected:x.expected})),{count:fixture.pages[0].repeatedCount,expected:fixture.pages[0].expected,kind:'li',classes:'partial-list'},{count:8,kind:'div',classes:'unknown-alpha'},{count:6,kind:'mixed',classes:'unknown-beta'},{count:4,kind:'nested',classes:'unknown-gamma'}].entries()){
  const expected=layout.expected??layout.count;const plain=layout.kind==='li';
  const rows=Array.from({length:layout.count},(_,i)=>({title:i===2||i===3?'Backend Engineer':'Ingeniero de software '+i,company:i===2||i===3?'Empresa duplicada':'Empresa '+i,id:String(9000000000+k*100+i),excluded:i===1}));
  const p=await browser.newPage({viewport:{width:1366,height:900}});
  await p.setContent(`<!doctype html><style>body{margin:0;display:flex}.list{width:470px;height:650px;overflow:auto;padding:8px}.rows{padding:0;margin:0;list-style:none}.row{box-sizing:border-box;width:440px;min-height:115px;border:1px solid gray;padding:10px;position:relative}.row button{position:absolute;right:5px;top:5px}.right{margin-left:90px;width:600px;height:650px;overflow:auto}.mainSurface{width:100%;min-height:90px}</style><div class=list tabindex="0"><div>39 resultados</div><ul class=rows></ul><button>Siguiente</button></div><div class=right><h1></h1><p></p><h2>Acerca del empleo</h2><ul><li>Requisitos de la oferta</li><li>Argentina remoto</li></ul></div><script>
  const rows=${JSON.stringify(rows)},kind=${JSON.stringify(layout.kind)},cls=${JSON.stringify(layout.classes)};window.clicks=[];window.dismiss=0;
  function select(i){const c=rows[i];location.hash='currentJobId='+c.id+'&keywords=fixture&start=0&f_TPR=r86400';document.title=c.title+' | '+c.company+' | LinkedIn';document.querySelector('.right h1').innerText=c.title;document.querySelector('.right p').innerText=c.company;if(kind!=='li')document.querySelectorAll('.row').forEach((el,j)=>el.setAttribute('aria-selected',String(j===i)));}
  rows.forEach((c,i)=>{const el=document.createElement(kind==='div'||kind==='mixed'&&i%2?'div':'li');el.className='row '+cls+' variant-'+i;if(el.tagName==='DIV'){el.setAttribute('role','button');el.tabIndex=0;}const main=kind==='nested'?document.createElement('div'):el;if(main!==el){main.className='mainSurface';main.setAttribute('role','button');main.tabIndex=0;el.append(main);}const title=document.createElement('span');title.innerText=c.title;main.append(title,document.createElement('br'),document.createTextNode(c.company),document.createElement('br'),document.createTextNode('Buenos Aires, Argentina (Híbrido)'),document.createElement('br'),document.createTextNode('Hace 2 horas'));const dismiss=document.createElement('button');dismiss.innerText='X';dismiss.setAttribute('aria-label','Descartar empleo');if(kind!=='li')el.append(dismiss);dismiss.addEventListener('click',e=>{e.stopPropagation();window.dismiss++});main.addEventListener('click',()=>{window.clicks.push(i);select(i);if(${expected}===rows.length)el.style.minHeight='105px'});document.querySelector('.rows').append(el);});select(0);
  </script>`);
  const discover=()=>p.evaluate(discoverSemanticCards,{expected});const d=await discover();assert.equal(d.mode,'semantic',JSON.stringify(d));assert.equal(d.count,rows.length);assert.ok(!d.selector.includes(layout.classes));
  // Regenerate every CSS class (keep layout via inline styles) after discovery.
  await p.evaluate(()=>{document.querySelectorAll<HTMLElement>('.row').forEach((el,i)=>{el.className='row regenerated-'+i;});});assert.equal((await discover()).selector,d.selector);
  const selector=d.selector,read=()=>p.evaluate(cardSnapshot,selector) as Promise<CardCandidate[]>;
  const context=(url:string,id?:string)=>searchContext(translate(url),0,id);const guard=()=>{};const check=async()=>{assert.ok(context(p.url()));};const records:any[]=[];
  const r=await identifyPage({read,expected,guard,parse:jobId,exclude:c=>rows[c.index].excluded,wait:()=>wait(20),scroll:action=>p.evaluate(resultSnapshot,{advance:action==='advance',reset:action==='reset',cardSelector:selector}),selectedId:async c=>{const id=localId(p.url()),title=cleanCardTitle(c.key.split('\n')[0]);return currentSelectionEvidence(c,await read(),id,await p.title(),await p.evaluate(detailTitleSnapshot,title))?id:null;},activate:async(card,observed)=>{const record:any={};records.push(record);return activateFullCard({page:p,selector,card,observed,expected,guard,check,take:()=>true,wait,delayMs:0,idFromUrl:localId,context,exclude:c=>rows[c.index].excluded,isBlocked:()=>false,record});}});
  assert.equal(r.complete,expected===rows.length,JSON.stringify({r,records},null,2));assert.equal(r.missing,expected-rows.length);assert.equal(r.candidates,rows.length);assert.equal(r.identified,rows.length-1);assert.equal(r.excluded,1);for(const [i,row] of r.cards.entries())if(row.status==='identified')assert.equal(row.id,rows[i].id);
  assert.equal(await p.evaluate(()=>(window as any).dismiss),0);assert.equal(await p.evaluate(()=>(window as any).clicks.length),plain?rows.length:rows.length-2);assert.ok(records.every(x=>x.clickProof?.trusted&&x.clickProof?.matched));
  // Real click on nested dismiss is never accepted as a card click.
  if(!plain){const c=(await read())[0],handle=await p.locator(selector).nth(c.index).elementHandle();await handle.scrollIntoViewIfNeeded();const proof=await handle.evaluateHandle(armCardClick,{selector,index:c.index,key:c.key,url:p.url()});await p.locator(selector).nth(c.index).locator('button').click();assert.equal((await proof.evaluate((x:any)=>x.finish())).matched,false);await proof.dispose();await handle.dispose();}
  console.log(`${layout.kind} / ${layout.count}: ${r.identified} identificadas, ${r.excluded} excluidas, ${r.unresolved} sin resolver; clases regeneradas; 0 clics de descarte durante extracción.`);await p.close();
 }
 const p=await browser.newPage({viewport:{width:1366,height:900}});
 const generic=(label:string)=>`<ul style="width:440px;padding:0;list-style:none">${Array.from({length:4},(_,i)=>`<li style="height:90px">${label} ${i}<br>Empresa<br>Buenos Aires</li>`).join('')}</ul>`;
 await p.setContent(generic('Notificación'));assert.equal((await p.evaluate(discoverSemanticCards,{expected:4})).mode,'unrecognized');
 await p.setContent(generic('Hace 2 horas')+generic('Hace 3 horas'));assert.equal((await p.evaluate(discoverSemanticCards,{expected:4})).mode,'unrecognized');
 await p.setContent(`<div style="margin-left:800px">${generic('Hace 2 horas')}</div>`);assert.equal((await p.evaluate(discoverSemanticCards,{expected:4})).mode,'unrecognized');
 console.log('Negativos: lista genérica, dos listas ambiguas y panel derecho rechazados.');await p.close();
}finally{await browser.close();}
