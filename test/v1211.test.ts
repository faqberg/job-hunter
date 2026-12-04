import test from 'node:test';import assert from 'node:assert/strict';
import {plannedPages,emptyPageReason} from '../src/sources/linkedin-pagination.ts';
import {checkAccess,LinkedInBlocked} from '../src/sources/linkedin-browser.ts';
test('regression: 5 results plus unrelated Next must remain on page one',()=>{assert.equal(plannedPages(5,3,1,true),1);assert.equal(plannedPages(25,3,1,true),1);assert.equal(plannedPages(0,3,1,true),1);});
test('known result totals continue to justify multiple pages',()=>{for(const [total,pages] of [[26,2],[44,2],[56,3]])for(const next of [true,false])assert.equal(plannedPages(total,3,1,next),pages);});
test('unknown totals only advance one page at a time when next visible',()=>{assert.equal(plannedPages(null,3,1,true),2);assert.equal(plannedPages(null,3,2,true),3);assert.equal(plannedPages(null,3,3,true),3);assert.equal(plannedPages(null,3,2,false),2);});
test('unexpected empty page is reported separately, not as successful coverage',()=>{assert.equal(emptyPageReason('Empleos recomendados',2,5),'página fuera del total informado');assert.equal(emptyPageReason('Empleos recomendados',2,56),'sin tarjetas reconocibles: cobertura parcial');assert.equal(emptyPageReason('No hay resultados',1,0),'sin resultados en la página');});
test('empty-page handling does not override access restrictions',()=>{for(const code of [403,429,999])assert.throws(()=>checkAccess(code,'https://www.linkedin.com/jobs/search/','No hay resultados'),LinkedInBlocked);});
