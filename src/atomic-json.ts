import {writeFileSync,renameSync,unlinkSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const transient=new Set(['EPERM','EACCES','EBUSY']);
const delays=[50,100,200,400,800,1000];
const sleeper=new Int32Array(new SharedArrayBuffer(4));
// A bounded synchronous retry for small local state files. Never remove the old target.
export function atomicJson(file:string,value:unknown,options:{rename?:typeof renameSync;wait?:(ms:number)=>void;pretty?:boolean}={}){
 const tmp=`${file}.${process.pid}.${randomUUID()}.tmp`;
 const rename=options.rename??renameSync;
 const wait=options.wait??((ms:number)=>{Atomics.wait(sleeper,0,0,ms);});
 try{
  writeFileSync(tmp,JSON.stringify(value,null,options.pretty?2:undefined),{mode:0o600,flag:'wx'});
  for(let i=0;;i++){
   try{rename(tmp,file);return;}
   catch(e){if(!transient.has((e as NodeJS.ErrnoException).code||'')||i>=delays.length)throw e;wait(delays[i]);}
  }
 }finally{try{unlinkSync(tmp);}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')console.warn('[Estado] No se pudo limpiar un temporal:',tmp);}}
}
