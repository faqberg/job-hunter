import {language} from './filter.ts';
import {norm} from './util.ts';
import type {Job} from './model.ts';
// High-confidence English only. Mixed/bilingual, short and ambiguous descriptions reach the LLM.
export function clearlyEnglish(description:string){
 const l=language(description);if(l.language!=='en'||l.words<120||l.ratio>0.08)return false;
 const words=description.split(/\s+/);for(let i=0;i<words.length;i+=40){const chunk=language(words.slice(i,i+80).join(' '));if(chunk.words>=25&&chunk.ratio>=0.35)return false;}
 return true;
}
const primary=/\b(?:backend|back.end|full.stack|fullstack|software engineer|software developer|desarrollador|programador|node\.?js|java developer|ai engineer|ia engineer|agentic ai|genai|inteligencia artificial|forward deployed engineer|solutions? architect|arquitecto de soluciones|tech lead|lider tecnico|jefe de desarrollo|engineering manager|integraciones|analista funcional|analista de sistemas|erp|automatizacion|platform automation)\b/;
const secondary=/\b(?:data|datos|business analyst|analista de procesos|product owner|product manager|transformacion digital|innovacion|fintech|payments|pagos|arquitectura|infraestructura|devops|bi|tecnologia)\b/;
const transferable=/\b(?:software|programacion|programming|desarrollo de sistemas|desarrollo de aplicaciones|api|apis|erp|sql|python|automatizacion|automation|integraciones|integration|inteligencia artificial|machine learning|llm|rag|mcp|transformacion digital|analisis de datos|data analytics|power bi|sistemas de informacion)\b/;
// Only explicit specialist occupations with corroborating duties and no transferable functions.
const specialist=[[/\b(?:ing\.? mecanico|ingeniero mecanico|mechanical engineer)\b/,/\b(?:equipos rotantes|equipos estaticos|bombas|compresores|mechanical design|piping)\b/],[/\b(?:medico clinico|medico asistencial|clinical physician|enfermero|enfermera)\b/,/\b(?:pacientes|atencion medica|patient care|diagnostico clinico)\b/],[/\b(?:ingeniero.*mantenimiento electronico|tecnico.*mantenimiento electronico)\b/,/\b(?:extrusion|mantenimiento preventivo|maquinaria|reparacion de equipos)\b/]];
export function localExclusion(j:Job,c:any):string|null{
 if(c.localAssessmentFilter===false)return null;
 if(c.spanishOnly&&clearlyEnglish(j.description))return 'idioma inglés inequívoco (filtro local)';
 const t=norm(j.title),d=norm(j.description);if(!primary.test(t)&&!transferable.test(d)&&specialist.some(([title,body])=>title.test(t)&&body.test(d)))return 'especialidad ajena inequívoca (filtro local)';
 return null;
}
export function assessmentPriority(j:Job){const t=norm(j.title),d=norm(j.description);return (primary.test(t)?100:secondary.test(t)?50:0)+(transferable.test(d)?15:0)+(/\b(?:fintech|pagos|payments|agentes|llm|mcp|rag|microservicios|microservices)\b/.test(d)?10:0);}
