import {existsSync,readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {atomicJson} from '../atomic-json.ts';
const UNLIMITED=Number.MAX_SAFE_INTEGER;
// Local UI-action caps are disabled. LinkedIn's own access checks and cooldowns remain active.
export const SESSION_ACTIONS=UNLIMITED, DAILY_ACTIONS=UNLIMITED, SESSION_SEARCH_PAGES=UNLIMITED;
type Action='search'|'detail'|'card';
export class NavigationBudget {
 private count=0;private searches=0;
 constructor(dir:string,_now=Date.now){mkdirSync(dir,{recursive:true});}
 get remaining(){return Math.max(0,Math.min(SESSION_ACTIONS-this.count,DAILY_ACTIONS-this.count));}
 can(kind:Action){return this.remaining>0&&(kind!=='search'||this.searches<SESSION_SEARCH_PAGES);}
 take(kind:Action){if(!this.can(kind))return false;this.count++;if(kind==='search')this.searches++;return true;}
 snapshot(){return {sessionActions:this.count,sessionLimit:SESSION_ACTIONS,searchPages:this.searches,searchPageLimit:SESSION_SEARCH_PAGES,actionsThisRun:this.count,limit24h:DAILY_ACTIONS,remaining:this.remaining,localLimitsDisabled:true};}
}
// Fair ordering of independent search queries.
// No retry of failed access, and no saved page offsets or account switching.
export class SearchHistory {
 private file:string;private entries:Record<string,number>;
 constructor(dir:string){this.file=join(dir,'linkedin-search-history.json');const raw=existsSync(this.file)?JSON.parse(readFileSync(this.file,'utf8')):{};if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.values(raw).some(x=>typeof x!=='number'||!Number.isFinite(x)))throw new Error('Historial de búsquedas inválido');this.entries=raw;}
 order(groups:{q:string;loc:string}[]){return [...groups].sort((a,b)=>(this.entries[JSON.stringify([a.q,a.loc])]||0)-(this.entries[JSON.stringify([b.q,b.loc])]||0));}
 mark(q:string,loc:string,now=Date.now()){this.entries[JSON.stringify([q,loc])]=now;atomicJson(this.file,this.entries);}
}
