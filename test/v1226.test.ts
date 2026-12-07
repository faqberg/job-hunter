import test from 'node:test';
import assert from 'node:assert/strict';
import {cardSelector,activateRenderedCards,cardSnapshot} from '../src/sources/linkedin-cards.ts';
import {excludedCompany} from '../src/excluded-companies.ts';
// Structural signatures from the earlier layout and the Dec 7 diagnostic.
const old='i5rg3i i5rf1e i5rh85 i5rko2 i5rko1 i5rjgf i5rjhb i5rjh7 i5rji3 i5rt0 i5rfvv i5rjq8 i5rayy';
const newer='juqg3i juqf1e juqh85 juqko3 juqko2 juqjgf juqjhb juqjh7 juqji3 juqt0 juqfvv juqjq8 juqayy';
const unrelated='juqjgi juqjhe juqjic juqji8 juqko3 juqko2 juqjgf juqjhb juqjh7 juqji3 juqt0 juqfvv juqjq8 juqayy';
// Match the simple compound CSS selectors in this module, for offline structural regression tests.
function matches(tag:string,role:string,tabindex:boolean,classes:string){
 return cardSelector.split(',').some(s=>{
  s=s.trim();assert.match(s,/^div\[role="button"\]\[tabindex\](?:\.[\w-]+)+$/);
  return tag==='DIV'&&role==='button'&&tabindex&&s.split('.').slice(1).every(c=>classes.split(/\s+/).includes(c));
 });
}
test('both observed LinkedIn card class families match',()=>{assert.ok(matches('DIV','button',true,old));assert.ok(matches('DIV','button',true,newer));});
test('unrelated controls and incomplete signatures do not match',()=>{assert.equal(matches('DIV','button',true,unrelated),false);assert.equal(matches('BUTTON','',true,newer),false);assert.equal(matches('DIV','button',false,newer),false);assert.equal(matches('DIV','link',true,newer),false);assert.equal(matches('DIV','button',true,'juqg3i juqko3 juqko2'),false);});
test('all four observed groups of 25,11,13,13 cards match without treating other role buttons as jobs',()=>{for(const n of [25,11,13,13]){const entries=[...Array(n).fill(newer),unrelated,unrelated];assert.equal(entries.filter(c=>matches('DIV','button',true,c)).length,n);}});
test('company exclusions remain before activation and two-attempt cap remains respected',async()=>{const rows=[{index:0,key:'Developer\nEY\nCABA',company:'EY'},{index:1,key:'FullStack Developer\nMendel\nCABA',company:'Mendel'},{index:2,key:'Analista\nFullStack\nCABA',company:'FullStack'},{index:3,key:'Analista de Procesos\nEmpresa A\nCABA',company:'Empresa A'},{index:4,key:'Backend\nEmpresa B\nCABA',company:'Empresa B'}];const clicked:number[]=[];const r=await activateRenderedCards({read:async()=>rows,exclude:c=>excludedCompany(c.company,['EY','FullStack']),guard:()=>{},limit:2,activate:async c=>{clicked.push(c.index);return String(100+c.index);}});assert.deepEqual(clicked,[1,3]);assert.equal(r.attempts,2);});
