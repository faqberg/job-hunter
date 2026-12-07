import {existsSync,readFileSync} from 'node:fs';import {join} from 'node:path';
import {normalize,type Job} from '../model.ts';import {fresh} from '../filter.ts';import {atomicJson} from '../atomic-json.ts';
export function cachedJob(row:any,now=Date.now()):Job|null{
 if(!row||row.accepted!==true||!/^\d+$/.test(String(row.id))||typeof row.description!=='string'||!row.description.trim()||!row.title||!row.company)return null;
 const j=normalize({source:'LinkedIn',id:String(row.id),url:`https://www.linkedin.com/jobs/view/${row.id}/`,title:row.title,company:row.company,location:row.location,description:row.description,modality:row.modality,publishedAt:row.parsedDate,recentSearchAt:row.recentSearchAt});return j&&fresh(j,now)?j:null;
}
export class LinkedInLocalCache{
 private rows=new Map<string,any>();private file:string;
 constructor(dir:string,now=Date.now()){this.file=join(dir,'linkedin-local-cache.json');for(const name of ['linkedin-audit-previous.json','linkedin-audit.json','linkedin-local-cache.json']){const f=join(dir,name);if(!existsSync(f))continue;try{const raw=JSON.parse(readFileSync(f,'utf8'));if(Array.isArray(raw))for(const r of raw){const j=cachedJob(r,now);if(j&&!this.rows.has(j.id))this.rows.set(j.id,r);}}catch{console.warn(`[LinkedIn] No se pudo leer ${name}; no se reutiliza.`);}}}
 recentRows(now=Date.now()){return [...this.rows.values()].filter(row=>cachedJob(row,now));}
 get(id:string,now=Date.now()){const row=this.rows.get(id);return cachedJob(row,now)?row:null;}
 put(row:any,now=Date.now()){const j=cachedJob(row,now);if(!j)return;this.rows.set(j.id,row);this.persist(now);}
 persist(now=Date.now()){for(const [id,row] of this.rows)if(!cachedJob(row,now))this.rows.delete(id);atomicJson(this.file,[...this.rows.values()]);}
}
