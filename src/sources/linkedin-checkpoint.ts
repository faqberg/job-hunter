import {existsSync,readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {atomicJson} from '../atomic-json.ts';
// Keep the previous audit if an interruption occurs before any new detail is confirmed.
export function auditCheckpoint(dir:string){
 let backedUp=false;
 return (rows:any[])=>{
  if(!rows.length)return;
  mkdirSync(dir,{recursive:true});const file=join(dir,'linkedin-audit.json');
  if(!backedUp){if(existsSync(file))atomicJson(join(dir,'linkedin-audit-previous.json'),JSON.parse(readFileSync(file,'utf8')),{pretty:true});backedUp=true;}
  atomicJson(file,rows,{pretty:true});
 };
}
