import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {config,env} from '../src/config.ts';
import {applyLinkedInSearchPlan,LINKEDIN_SEARCH_GROUPS} from '../src/search-plan.ts';
import {expandProfile,expandAnalystProfile,LEADERSHIP_QUERIES,ANALYST_QUERIES} from '../src/profile-expansion.ts';
import {searchUrl} from '../src/sources/linkedin-browser.ts';
import {SearchHistory} from '../src/sources/linkedin-budget.ts';
import {pageLimit,selectDetails} from '../src/sources/linkedin-full.ts';
const expected=[
 'Backend OR "Back End" OR Node.js',
 '"AI Engineer" OR GenAI OR LLM OR "Inteligencia Artificial"',
 '"Solutions Engineer" OR "Solutions Architect" OR "Forward Deployed Engineer" OR "Integration Engineer"',
 '"Software Engineer" OR "Software Developer" OR "Full Stack" OR "Product Engineer"',
 '"Software Architect" OR "Platform Engineer" OR "Arquitecto de Software"',
 '"Data Engineer" OR "Transformación Digital" OR "Technical Consultant" OR "Implementation Engineer"',
];
test('runtime config activates exactly the six approved expressions and one location',()=>{
 const c=config();assert.deepEqual(c.searchQueries,expected);assert.deepEqual(c.linkedin.locations,['Argentina']);assert.equal(c.maxAgeHours,24);assert.equal(c.allowUnknownDate,false);
 assert.ok([...LEADERSHIP_QUERIES,...ANALYST_QUERIES].every(q=>!c.searchQueries.includes(q)));
 assert.equal(new Set(c.searchQueries).size,6);assert.deepEqual(LINKEDIN_SEARCH_GROUPS.map(g=>g.query),expected);
});
test('existing profile and expansion flags cannot reintroduce old queries; no profile writes',()=>{
 const dir=mkdtempSync(join(tmpdir(),'jh45-'));const previous=env.CONFIG_PATH;
 try{
  const raw=JSON.parse(readFileSync('config/profile.json','utf8'));
  const custom={...raw,searchQueries:['Mi consulta antigua','Tech Lead'],leadershipExpansion:true,analystExpansion:true,linkedin:{...raw.linkedin,locations:['Argentina','Chile'],delayMs:5500},minScore:73,profileSummary:'Perfil personalizado'};
  const path=join(dir,'profile.json');const original=JSON.stringify(custom);writeFileSync(path,original);env.CONFIG_PATH=path;
  const c=config();assert.deepEqual(c.searchQueries,expected);assert.deepEqual(c.linkedin.locations,['Argentina']);assert.equal(c.linkedin.delayMs,5500);assert.equal(c.minScore,73);assert.equal(c.profileSummary,'Perfil personalizado');assert.equal(readFileSync(path,'utf8'),original);
  assert.deepEqual(applyLinkedInSearchPlan(c),c);
  const disabled=applyLinkedInSearchPlan(expandAnalystProfile(expandProfile({...custom,leadershipExpansion:false,analystExpansion:false})));assert.deepEqual(disabled.searchQueries,expected);
 }finally{if(previous===undefined)delete env.CONFIG_PATH;else env.CONFIG_PATH=previous;rmSync(dir,{recursive:true,force:true});}
});
test('all six expressions round-trip through LinkedIn URLs, including quotes, OR, accents and paging',()=>{
 for(const q of expected)for(const page of [0,1,19]){const u=new URL(searchUrl(q,'Argentina',page));assert.equal(u.origin,'https://www.linkedin.com');assert.equal(u.pathname,'/jobs/search/');assert.deepEqual(u.searchParams.getAll('keywords'),[q]);assert.equal(u.searchParams.get('location'),'Argentina');assert.equal(u.searchParams.get('f_TPR'),'r86400');assert.equal(u.searchParams.get('start'),String(page*25));}
});
test('old search history does not revive old queries; rotation retains all six',()=>{
 const dir=mkdtempSync(join(tmpdir(),'jh45-history-'));try{const history=new SearchHistory(dir);for(const q of [...LEADERSHIP_QUERIES,...ANALYST_QUERIES])history.mark(q,'Argentina',100);const groups=expected.map(q=>({q,loc:'Argentina'}));assert.deepEqual(history.order(groups),groups);history.mark(expected[0],'Argentina',200);assert.deepEqual(history.order(groups),[...groups.slice(1),groups[0]]);}finally{rmSync(dir,{recursive:true,force:true});}
});
test('full discovery retains the existing page ceiling and global ID deduplication',()=>{
 assert.equal(pageLimit({...config().linkedin,fullDiscovery:true}),20);assert.deepEqual(selectDetails([['1','2'],['1','3'],['2','4']]),['1','2','3','4']);
});
