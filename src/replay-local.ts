import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {normalize,type Job} from './model.ts';
import {fresh} from './filter.ts';

export function jobsFromAudit(rows:unknown):Job[]{
 if(!Array.isArray(rows))throw new Error('linkedin-audit.json inválido: se esperaba un array');
 const jobs:Job[]=[];
 for(const r of rows){
  if(!r||r.accepted!==true||!/^\d+$/.test(String(r.id))||typeof r.description!=='string'||!r.description.trim())continue;
  const j=normalize({source:'LinkedIn',id:String(r.id),url:`https://www.linkedin.com/jobs/view/${r.id}/`,title:r.title,company:r.company,location:r.location,description:r.description,modality:r.modality,publishedAt:r.parsedDate,recentSearchAt:r.recentSearchAt});
  if(j)jobs.push(j);
 }
 return jobs;
}

// All local accepted full descriptions, including renamed copies of audits. No browser imports.
export function loadLocalJobs(dir:string,now=Date.now()){
 const files=readdirSync(dir).filter(n=>/^linkedin-audit(?:-previous|\([^()]+\))?\.json$/.test(n)||n==='linkedin-local-cache.json'||n==='pending-offers.json').sort();
 const sources:{file:string;records:number}[]=[];const warnings:string[]=[];const map=new Map<string,Job>();let duplicates=0;
 for(const file of files){
  let jobs:Job[];try{const raw=JSON.parse(readFileSync(join(dir,file),'utf8').replace(/^\uFEFF/,''));if(!Array.isArray(raw))throw Error('se esperaba un array');jobs=file==='pending-offers.json'?raw.filter(r=>r?.source==='LinkedIn'&&/^\d+$/.test(String(r.id))&&typeof r.description==='string'&&r.description.trim()&&!r.snippet).map(r=>normalize({...r,url:`https://www.linkedin.com/jobs/view/${r.id}/`})).filter((j):j is Job=>j!==null):jobsFromAudit(raw);}
  catch(e){warnings.push(`${file}: no se pudo leer (${e instanceof Error?e.message.slice(0,100):'error'})`);continue;}
  sources.push({file,records:jobs.length});
  for(const j of jobs){const old=map.get(j.id);if(!old){map.set(j.id,j);continue;}duplicates++;
   // Prefer genuinely recent observations, then the fuller description. Never synthesize dates.
   const time=(x:Job)=>Math.max(Date.parse(x.publishedAt||'')||0,Date.parse(x.recentSearchAt||'')||0);
   if((fresh(j,now)&&!fresh(old,now))||(fresh(j,now)===fresh(old,now)&&(time(j)>time(old)||(time(j)===time(old)&&j.description.length>old.description.length))))map.set(j.id,j);
  }
 }
 const jobs=[...map.values()];return {jobs,sources,warnings,duplicates,fresh:jobs.filter(j=>fresh(j,now)).length};
}
