import test from 'node:test';
import assert from 'node:assert/strict';
import {descriptionMetadata,visibleMetadata} from '../src/sources/linkedin-metadata.ts';
import {parseVisibleDate} from '../src/sources/linkedin-browser.ts';
test('explicit description location and hybrid mode',()=>{assert.deepEqual(descriptionMetadata('Construimos sistemas.\n\nHibrido. Ubicación: Buenos Aires, Argentina.'),{location:'Hibrido. Ubicación: Buenos Aires, Argentina.',modality:'hybrid'});assert.equal(descriptionMetadata('Modalidad híbrida. Site Saavedra, CABA.').modality,'hybrid');});
test('description without explicit location does not assume search country',()=>{assert.equal(descriptionMetadata('Trabajamos en productos para toda América Latina.').location,'');});
test('missing job identity cannot yield a date',()=>{assert.equal(visibleMetadata({id:'123',title:'',company:'X'}).dateText,'');});
test('date still fails closed for old, reposted and unknown values',()=>{const n=Date.parse('2026-12-04T12:00:00Z');assert.equal(parseVisibleDate('hace 1 día',undefined,n),null);assert.equal(parseVisibleDate('Republicado hace 4 horas',undefined,n),null);assert.equal(parseVisibleDate('',undefined,n),null);assert.ok(parseVisibleDate('Argentina · hace 16 horas · Promocionado',undefined,n));});
