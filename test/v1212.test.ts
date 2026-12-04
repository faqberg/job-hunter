import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,renameSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {atomicJson} from '../src/atomic-json.ts';
import {Groq} from '../src/ai.ts';
const failure=(code:string)=>Object.assign(new Error(code),{code});
function fixture(fn:(file:string,dir:string)=>void){const dir=mkdtempSync(join(tmpdir(),'jh-atomic-'));try{fn(join(dir,'state.json'),dir);}finally{rmSync(dir,{recursive:true,force:true});}}
test('temporary Windows EPERM retries with original state preserved',()=>fixture((file,dir)=>{writeFileSync(file,'{"old":true}');let attempts=0;const waits:number[]=[];atomicJson(file,{new:true},{rename:(from,to)=>{assert.equal(readFileSync(file,'utf8'),'{"old":true}');if(++attempts<=2)throw failure('EPERM');renameSync(from,to);},wait:ms=>waits.push(ms)});assert.equal(attempts,3);assert.deepEqual(waits,[50,100]);assert.deepEqual(JSON.parse(readFileSync(file,'utf8')),{new:true});assert.deepEqual(readdirSync(dir),['state.json']);}));
test('persistent lock fails closed and keeps previous JSON',()=>fixture((file,dir)=>{writeFileSync(file,'{"old":true}');let attempts=0;assert.throws(()=>atomicJson(file,{new:true},{rename:()=>{attempts++;throw failure('EBUSY');},wait:()=>{}}),/EBUSY/);assert.equal(attempts,7);assert.equal(readFileSync(file,'utf8'),'{"old":true}');assert.deepEqual(readdirSync(dir),['state.json']);}));
test('nontransient error is not retried',()=>fixture((file)=>{let attempts=0;assert.throws(()=>atomicJson(file,{x:1},{rename:()=>{attempts++;throw failure('ENOSPC');},wait:()=>assert.fail('unexpected retry')}),/ENOSPC/);assert.equal(attempts,1);}));
test('legacy temporary file is not reused or overwritten',()=>fixture((file,dir)=>{writeFileSync(file+'.tmp','old temporary');atomicJson(file,{ok:true});assert.equal(readFileSync(file+'.tmp','utf8'),'old temporary');assert.deepEqual(JSON.parse(readFileSync(file,'utf8')),{ok:true});assert.deepEqual(readdirSync(dir).sort(),['state.json','state.json.tmp']);}));
test('Groq preserves persisted token accounting and cache on restart',()=>fixture((_file,dir)=>{const g=new Groq(dir,'fake');g.entries=[{at:Date.now(),tokens:4747}];g.cache={abc:{at:Date.now(),value:{spanish:true,score:75,resumen:'Mendel'}}};g.persist();const reopened=new Groq(dir,'fake');assert.equal(reopened.used(),4747);assert.equal(reopened.cache.abc.value.score,75);assert.deepEqual(readdirSync(dir),['groq-state.json']);}));
