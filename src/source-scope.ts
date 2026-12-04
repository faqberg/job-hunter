import type {Job} from './model.ts';
export type SourceScope='linkedin'|'all';
export function sourceScope(value?:string):SourceScope{
 const v=(value??'linkedin').trim().toLowerCase();
 if(v==='linkedin'||v==='all')return v;
 throw new Error('JOBHUNTER_SOURCES debe ser linkedin o all');
}
export function partitionOffers(jobs:Job[],scope:SourceScope){
 return scope==='all'?{active:[...jobs],suspended:[]}:{active:jobs.filter(j=>j.source==='LinkedIn'),suspended:jobs.filter(j=>j.source!=='LinkedIn')};
}
