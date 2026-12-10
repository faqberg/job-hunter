// Optional integration test: uses Chromium and a local fulfilled route only.
// No LinkedIn session, credentials, Groq or Telegram. Synthetic IDs are used
// where the actual report had no ID. Run with npm run test:browser.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {activateFullCard} from '../src/sources/linkedin-selection.ts';
import {identifyPage,currentSelectionEvidence} from '../src/sources/linkedin-identification.ts';
import {cardSnapshot,cardSelector,cleanCardTitle,detailTitleSnapshot,armCardClick,type CardCandidate} from '../src/sources/linkedin-cards.ts';
import {resultSnapshot} from '../src/sources/linkedin-scroll.ts';
import {jobId} from '../src/sources/linkedin-browser.ts';
import {searchContext} from '../src/sources/linkedin-pagination.ts';
const {chromium}=await import(process.env.PLAYWRIGHT_TEST_MODULE||'playwright');
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),...(process.env.CHROMIUM_PATH?{args:['--no-sandbox']}: {})});
const fixtures=JSON.parse(readFileSync(new URL('./fixtures-v1241-duplicates.json',import.meta.url),'utf8'));
const wait=async(ms:number)=>new Promise<void>(r=>setTimeout(r,Math.min(ms,30)));
try{
 for(const f of fixtures){
  const rows=f.cards.map((c:any)=>({title:c.key.split('\n')[0],clean:cleanCardTitle(c.key.split('\n')[0]),company:c.company,id:c.index===f.failedIndex?f.failure.afterId:c.id||String(8000000000+c.index),excluded:c.status==='excluded'}));
  const ctx=await browser.newContext({viewport:{width:1366,height:900},serviceWorkers:'block'});const p=await ctx.newPage();
  const html=`<!doctype html><style>body{margin:0;display:flex}.list{width:470px;height:650px;overflow-y:auto;padding:8px}.card{box-sizing:border-box;width:440px;min-height:115px;border:1px solid gray;padding:10px;position:relative}.card button{position:absolute;right:5px;top:5px}.right{margin-left:90px;width:600px;height:650px;overflow:auto}</style><div class=list></div><div class=right><h1></h1><p></p><h2>Acerca del empleo</h2><div>Descripción de prueba local.</div></div><script>
  const rows=${JSON.stringify(rows).replace(/</g,'\\u003c')};window.clicks=[];window.dismiss=0;window.noop=-1;
  function select(i){const c=rows[i];location.hash='currentJobId='+c.id+'&keywords=fixture&start=0&f_TPR=r86400';document.title=c.clean+' | '+c.company+' | LinkedIn';document.querySelector('.right h1').innerText=c.clean;document.querySelector('.right p').innerText=c.company;}
  rows.forEach((c,i)=>{const el=document.createElement('div');el.className='card mqxg4z mqxf1z mqxiam mqxkrd mqxkrc';el.setAttribute('role','button');el.tabIndex=0;const title=document.createElement('span');title.innerText=c.title;el.append(title,document.createElement('br'),document.createTextNode(c.company),document.createElement('br'),document.createTextNode('CABA'));const dismiss=document.createElement('button');dismiss.innerText='X';dismiss.setAttribute('aria-label','Descartar empleo');el.append(dismiss);dismiss.addEventListener('click',e=>{e.stopPropagation();window.dismiss++});el.addEventListener('click',()=>{window.clicks.push(i);if(window.noop===i){window.noop=-1;return;}select(i);el.style.minHeight='105px'});document.querySelector('.list').append(el);});select(0);
  </script>`;
  // Every request is intercepted locally. No request reaches LinkedIn.
  await p.route('**/*',async(route:any)=>{if(route.request().isNavigationRequest())await route.fulfill({status:200,contentType:'text/html',body:html});else await route.abort();});
  await p.setContent(html);await p.waitForURL(/currentJobId=/);
  const read=()=>p.evaluate(cardSnapshot,cardSelector) as Promise<CardCandidate[]>;
  const translate=(url:string)=>url.replace('about:blank#','https://www.linkedin.com/jobs/search-results/?');
  const localId=(url:string)=>jobId(translate(url));
  const context=(url:string,id?:string)=>searchContext(translate(url),0,id)&&new URL(translate(url)).searchParams.get('keywords')==='fixture';
  const guard=()=>{};const check=async()=>{assert.equal(context(p.url()),true,p.url());};
  const records:any[]=[];const activate=async(card:CardCandidate,observed:CardCandidate[])=>{const record:any={};records.push(record);return activateFullCard({page:p,selector:cardSelector,card,observed,expected:rows.length,guard,check,take:()=>true,wait,delayMs:0,idFromUrl:localId,context,exclude:c=>rows[c.index].excluded,isBlocked:()=>false,record});};
  // Force one real no-op on the first failing twin, then allow the retry.
  await p.evaluate((i:number)=>(window as any).noop=i,f.failedIndex);
  const r=await identifyPage({read,expected:rows.length,guard,parse:jobId,exclude:c=>rows[c.index].excluded,wait:()=>wait(30),scroll:action=>p.evaluate(resultSnapshot,{advance:action==='advance',reset:action==='reset',cardSelector}),selectedId:async c=>{const id=localId(p.url()),title=cleanCardTitle(c.key.split('\n')[0]);return currentSelectionEvidence(c,await read(),id,await p.title(),await p.evaluate(detailTitleSnapshot,title))?id:null;},activate});
  assert.equal(r.complete,true,JSON.stringify({r,records},null,2));assert.equal(r.identified,rows.filter((c:any)=>!c.excluded).length);assert.equal(r.excluded,rows.filter((c:any)=>c.excluded).length);assert.equal(r.candidates,rows.length);assert.equal(r.ids.length,r.identified);for(const [i,row] of r.cards.entries()){if(row.status==='identified')assert.equal(row.id,rows[i].id,`ID de ocurrencia ${i}`);}
  const clicks=await p.evaluate(()=>(window as any).clicks) as number[];assert.equal(clicks.length,r.identified);assert.equal(clicks.filter(i=>i===f.failedIndex).length,2);assert.equal(new Set(clicks).size,r.identified-1);assert.equal(await p.evaluate(()=>(window as any).dismiss),0);assert.equal(await p.locator('.right').evaluate((el:HTMLElement)=>el.scrollTop),0);
  assert.ok(records.every(x=>x.clickProof?.trusted&&x.clickProof?.matched&&x.clickProof?.count===1));assert.ok(records.some(x=>x.reason?.includes('reintento diferido')));assert.ok(records.some(x=>x.confirmed&&x.confirmation?.uniqueIdentity===false));
  // Synthetic click and nested dismiss action must not count as verified hits.
  const card=(await read())[0];const handle=await p.locator(cardSelector).nth(card.index).elementHandle();await handle.scrollIntoViewIfNeeded();const proof=await handle.evaluateHandle(armCardClick,{selector:cardSelector,index:card.index,key:card.key,url:p.url()});await handle.evaluate((el:HTMLElement)=>el.click());const synthetic=await proof.evaluate((x:any)=>x.finish());assert.equal(synthetic.trusted,false);await proof.dispose();
  const fresh=(await read())[0];const bad=await handle.evaluateHandle(armCardClick,{selector:cardSelector,index:fresh.index,key:fresh.key,url:p.url()});await p.locator(cardSelector).nth(0).locator('button').click();const nested=await bad.evaluate((x:any)=>x.finish());assert.equal(nested.trusted,true);assert.equal(nested.matched,false);await bad.dispose();await handle.dispose();
  console.log(`${f.query}: ${r.identified} identificadas + ${r.excluded} excluidas / ${r.candidates}; ${clicks.length} clics reales (1 no-op recuperado), 0 descartes durante extracción.`);
  await ctx.close();
 }
}finally{await browser.close();}
