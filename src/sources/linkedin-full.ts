// Full mode is explicit and limited to ordinary rendered UI, never bypassing access controls.
// A ceiling on pages guards against erroneous reported counts and endless navigation.
export const FULL_PAGE_SAFETY_CAP=20;
export function pageLimit(opt:any){return opt.fullDiscovery===true?FULL_PAGE_SAFETY_CAP:opt.autoPagination===false?opt.pagesPerQuery:3;}
export function selectDetails(groups:string[][],limit?:number){
 const selected:string[]=[],seen=new Set<string>();
 const max=limit??Infinity;
 for(let i=0;i<Math.max(0,...groups.map(g=>g.length))&&selected.length<max;i++)for(const g of groups){const id=g[i];if(id&&!seen.has(id)){seen.add(id);selected.push(id);}if(selected.length>=max)break;}
 return selected;
}
export function fullCardBudget(visibleCards:number){return Math.max(0,Math.floor(visibleCards));}
