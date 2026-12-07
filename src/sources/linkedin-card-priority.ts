import {cleanCardTitle,type CardCandidate} from './linkedin-cards.ts';
import {has} from '../util.ts';
// Local, title-only prioritization. No network, no eligibility decisions or hard exclusions.
const strong=['backend','back end','back-end','node.js','nodejs','full stack','fullstack','java developer','desarrollador java','flutter','software engineer','software developer','desarrollador de software','ai engineer','inteligencia artificial','llm','ai-native','product builder','solutions architect','arquitecto de soluciones','arquitecto de software','integraciones','integration engineer','tech lead','líder técnico','engineering manager','jefe de desarrollo','transformación digital','automatización','data engineer','ingeniero de datos','machine learning','motor de decisión'];
const adjacent=['analista funcional','analista de sistemas','analista de procesos','business analyst','erp','innovación','implementación it','analista','especialista','desarrollador','developer','consultor','product','data'];
const specialist=['desarrollador electrónico','electrónica','firmware','sales analyst','analista de ventas','consultores sap','consultor sap','salesforce marketing','database administration','dba','laboratorio clínico','bioquímico'];
export function cardTier(card:CardCandidate){const t=cleanCardTitle(card.key.split('\n')[0]);if(strong.some(x=>has(t,x)))return 0;if(specialist.some(x=>has(t,x)))return 3;if(adjacent.some(x=>has(t,x)))return 1;return 2;}
// Prioritize unreviewed cards, then relevance; for previously reviewed cards use relevance first, then oldest-first.
export function cardPriority(card:CardCandidate,historyTimestamp:number,alreadyInCycle=false){if(alreadyInCycle)return Number.MAX_SAFE_INTEGER;return (historyTimestamp>0?1e14+historyTimestamp:0)+cardTier(card)*1e13;}
