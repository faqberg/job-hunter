import {existsSync,readFileSync} from 'node:fs';
// Match complete employer names, never substrings of titles or descriptions.
export function companyKey(value:unknown){return typeof value==='string'?value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,''):'';}
export function excludedCompany(company:unknown,list:unknown):boolean{
 const key=companyKey(company);return !!key&&Array.isArray(list)&&list.some(name=>companyKey(name)===key);
}
export function readExcludedCompanies(path:string):string[]{
 if(!existsSync(path))return [];
 const value=JSON.parse(readFileSync(path,'utf8'));
 if(!Array.isArray(value)||value.some(name=>typeof name!=='string'||!companyKey(name)))throw new Error('config/excluded-companies.json: se esperaba un array de nombres de empresas no vacíos');
 return [...new Map(value.map((name:string)=>[companyKey(name),name.trim()])).values()];
}
