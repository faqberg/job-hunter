import test from 'node:test';
import assert from 'node:assert/strict';
import {selectionEvidence} from '../src/sources/linkedin-cards.ts';
test('visible title can confirm before browser tab updates',()=>assert.equal(selectionEvidence('Backend Developer','123','Empleos | LinkedIn',['Backend Developer']),true));
test('conflicting visible title is not overridden by tab',()=>assert.equal(selectionEvidence('Backend Developer','123','Backend Developer | Mendel | LinkedIn',['Other Job']),false));
test('matching tab is fallback if no explicit visible title',()=>assert.equal(selectionEvidence('Backend Developer','123','Backend Developer | Mendel | LinkedIn',[]),true));
test('no ID means no confirmation',()=>assert.equal(selectionEvidence('Backend Developer',null,'Backend Developer | Mendel | LinkedIn',['Backend Developer']),false));
test('generic title and absent detail fail safely',()=>assert.equal(selectionEvidence('Backend Developer','123','Empleos | LinkedIn',[]),false));
