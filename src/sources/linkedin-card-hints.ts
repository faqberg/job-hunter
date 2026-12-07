import {existsSync,readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {companyKey,excludedCompany} from '../excluded-companies.ts';
import {cleanCardTitle,type CardCandidate} from './linkedin-cards.ts';
const DAY=86400000;
const titleKey=(title:string)=>cleanCardTitle(title).toLowerCase();
// Only a temporary deferral hint, never a job ID or a permanent rejection.
export class CardReviewHints{
 private rows=new Map<string,Set<string>>();
 constructor(dir:string,excluded:unknown,accepted:any[]=[],now=Date.now()){
  for(const row of accepted)this.remember(row.title,row.company);
  for(const name of ['linkedin-audit-previous.json','linkedin-audit.json']){
   const file=join(dir,name);if(!existsSync(file))continue;
   try{const at=statSync(file).mtimeMs;const rows=JSON.parse(readFileSync(file,'utf8'));if(!Array.isArray(rows))continue;
    for(const row of rows){const seen=row.observedAt?Date.parse(row.observedAt):at;if(seen>now-DAY&&seen<=now&&row.accepted===false&&excludedCompany(row.company,excluded))this.remember(row.title,row.company);}
   }catch{/* Invalid audit is not evidence. */}
  }
 }
 remember(title:unknown,company:unknown){if(typeof title!=='string')return;const t=titleKey(title),c=companyKey(company);if(!t||!c)return;if(!this.rows.has(t))this.rows.set(t,new Set());this.rows.get(t)!.add(c);}
 defer(card:CardCandidate){const names=this.rows.get(titleKey(card.key.split('\n')[0]));if(!names?.size)return false;const c=companyKey(card.company);if(c&&names.has(c))return true;
  // Do not override a different, explicitly labelled employer. Ambiguous
  // employer text is insufficient to justify another click on a known title.
  return card.companySource!=='explicit'||!c;
 }
}
