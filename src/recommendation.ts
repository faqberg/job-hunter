import type {Assessment} from './ai.ts';
import type {Job} from './model.ts';
import {norm} from './util.ts';
export type RecommendationCategory='compatible'|'exploratory'|'none';
export function exploratoryEvidence(a:Assessment,j:Job){const q=norm(a.potentialEvidence);return a.potential==='high'&&typeof a.potentialReason==='string'&&!!a.potentialReason.trim()&&q.length>=12&&norm(j.description).includes(q);}
export function recommendation(a:Assessment,j:Job,c:any):RecommendationCategory{
 if(a.spanish!==true||a.eligible!==true||!Number.isInteger(a.score)||a.score<0||a.score>100)return 'none';
 if(a.score>=c.minScore)return 'compatible';
 // Potential is informational. Exploration is limited to the 40–59 band.
 if(c.exploratoryNotifications!==false&&a.score>=40&&a.score<60)return 'exploratory';
 return 'none';
}
export function recommendationLabel(category?:string){return category==='exploratory'?'🧭 Oportunidad exploratoria — salto profesional':category==='compatible'?'🎯 Oportunidad compatible':'';}

export function exploratoryNote(){return 'Compatibilidad parcial (40–59): revisá las fortalezas y brechas antes de decidir si postularte.';}
export function analysisWarning(a:Pick<Assessment,'resumen'|'eligible'|'restriction'|'evidence'>){
 const t=norm(a.resumen);
 return a.eligible===true && (!a.restriction||a.restriction==='none') && /(?:ingles|english).{0,55}(?:exclu|obligatori|avanzad|required|mandatory|impide)|(?:no (?:sea|es) elegible|inelegible|impiden la elegibilidad)/.test(t) ? 'Advertencia: el análisis IA menciona una restricción no validada. No se utiliza como veto; revisá la publicación original.' : '';
}
