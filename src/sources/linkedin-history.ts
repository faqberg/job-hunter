import {atomicJson} from '../atomic-json.ts';
import {existsSync,mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
const DAY=86400000;
// A local priority hint only: never treats a card fingerprint as a job ID or permanently excludes it.
export class CardHistory {
 private entries=new Map<string,number>();
 private file:string;
 private dir:string;
 constructor(dir:string,now=Date.now()){
  this.dir=dir;
  this.file=join(dir,'linkedin-card-history.json');
  if(existsSync(this.file))try{
   const raw=JSON.parse(readFileSync(this.file,'utf8'));
   if(raw&&typeof raw==='object'&&!Array.isArray(raw))for(const [k,v] of Object.entries(raw))if(/^[a-f0-9]{32}$/.test(k)&&typeof v==='number'&&Number.isFinite(v)&&v<=now&&v>now-DAY)this.entries.set(k,v);
  }catch{console.warn('[LinkedIn] Historial de prioridad no legible; se inicia vacío.');}
 }
 get size(){return this.entries.size;}
 priority(key:string,now=Date.now()){const t=this.entries.get(key)||0;return t>now-DAY&&t<=now?t:0;}
 mark(keys:Iterable<string>,now=Date.now()){for(const k of keys)if(/^[a-f0-9]{32}$/.test(k))this.entries.set(k,now);}
 persist(now=Date.now()){
  for(const [k,v] of this.entries)if(v<=now-DAY||v>now)this.entries.delete(k);
  mkdirSync(this.dir,{recursive:true});atomicJson(this.file,Object.fromEntries(this.entries));
 }
}
