import {existsSync,readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {atomicJson} from '../atomic-json.ts';
const DAY=86400000;
// Conservative local limits on our explicit UI actions, not on HTTP requests.
// No retry, no resetting the counter when an access restriction is detected.
export const SESSION_ACTIONS=12, DAILY_ACTIONS=24, SESSION_SEARCH_PAGES=4;
type Action='search'|'detail'|'card';
type Entry={at:number;kind:Action};
export class NavigationBudget {
 private file:string;private entries:Entry[];private count=0;private searches=0;
 private now:()=>number;
 constructor(dir:string,now=Date.now){this.now=now;mkdirSync(dir,{recursive:true});this.file=join(dir,'linkedin-navigation-budget.json');const raw=existsSync(this.file)?JSON.parse(readFileSync(this.file,'utf8')):[];if(!Array.isArray(raw)||raw.some(x=>!x||!Number.isFinite(x.at)||!['search','detail','card'].includes(x.kind)))throw new Error('Presupuesto LinkedIn inválido; no se iniciará la navegación');this.entries=raw;}
 private prune(){const cutoff=this.now()-DAY;this.entries=this.entries.filter(x=>x.at>cutoff);}
 get remaining(){this.prune();return Math.max(0,Math.min(SESSION_ACTIONS-this.count,DAILY_ACTIONS-this.entries.length));}
 can(kind:Action){return this.remaining>0&&(kind!=='search'||this.searches<SESSION_SEARCH_PAGES);}
 take(kind:Action){if(!this.can(kind))return false;const next=[...this.entries,{at:this.now(),kind}];atomicJson(this.file,next);this.entries=next;this.count++;if(kind==='search')this.searches++;return true;}
 snapshot(){return {sessionActions:this.count,sessionLimit:SESSION_ACTIONS,searchPages:this.searches,searchPageLimit:SESSION_SEARCH_PAGES,used24h:this.entries.length,limit24h:DAILY_ACTIONS,remaining:this.remaining};}
}
// Fair ordering of independent search queries, within the same restrictive budget.
// No retry of failed access, and no saved page offsets or account switching.
export class SearchHistory {
 private file:string;private entries:Record<string,number>;
 constructor(dir:string){this.file=join(dir,'linkedin-search-history.json');const raw=existsSync(this.file)?JSON.parse(readFileSync(this.file,'utf8')):{};if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.values(raw).some(x=>typeof x!=='number'||!Number.isFinite(x)))throw new Error('Historial de búsquedas inválido');this.entries=raw;}
 order(groups:{q:string;loc:string}[]){return [...groups].sort((a,b)=>(this.entries[JSON.stringify([a.q,a.loc])]||0)-(this.entries[JSON.stringify([b.q,b.loc])]||0));}
 mark(q:string,loc:string,now=Date.now()){this.entries[JSON.stringify([q,loc])]=now;atomicJson(this.file,this.entries);}
}
