import {norm} from './util.ts';
export const LEADERSHIP_QUERIES=['Jefe de Desarrollo','Líder Técnico','Tech Lead','Desarrollador','Transformación Digital','Innovación Tecnológica'];
export const LEADERSHIP_GROUP={name:'Liderazgo tecnológico e IA',terms:['jefe de desarrollo','jefatura de desarrollo','jefe de sistemas','jefe de tecnología','líder técnico','lider de desarrollo','líder de ingeniería','tech lead','technical lead','technical leader','software technical leader','software development manager','engineering manager','head of engineering','head of software','head of development','gerente de desarrollo','coordinador de desarrollo','transformación digital','innovación tecnológica','automatización de procesos','ai operations','ai deployment','ai lead','líder de ia']};
export const LEADERSHIP_CONTEXT='Experiencia real gestionando empleados, prioridades y operaciones de un negocio textil, además de diseñar, desarrollar, implementar y mantener su ERP y soluciones de IA. Relevamiento de necesidades, decisiones técnicas, integración de sistemas y trato con usuarios. Gestión operativa transferible a liderazgo tecnológico; no equivale a años como jefe formal de desarrollo ni a gestión de equipos de ingeniería.';
// Runtime-only additive defaults: never overwrite the user's profile.json or stored data.
export function expandProfile(c:any){
 if(c.leadershipExpansion===false)return c;
 const unique=(items:string[])=>[...new Map(items.map(x=>[norm(x),x])).values()];
 const existing=c.roleGroups.find((g:any)=>norm(g.name)===norm(LEADERSHIP_GROUP.name));
 const group={name:LEADERSHIP_GROUP.name,terms:unique([...(existing?.terms||[]),...LEADERSHIP_GROUP.terms])};
 return {...c,searchQueries:unique([...LEADERSHIP_QUERIES,...c.searchQueries]),roleGroups:[group,...c.roleGroups.filter((g:any)=>norm(g.name)!==norm(group.name))],leadershipContext:c.leadershipContext??LEADERSHIP_CONTEXT};
}

// Search expansion independent of leadership and without replacing user configuration.
export const ANALYST_QUERIES=['Analista','Analista Funcional','Analista de Sistemas','Analista de Procesos','Business Analyst'];
export const ANALYST_GROUP={name:'Análisis funcional y transformación digital',terms:['analista','analyst','analista funcional','analista de sistemas','analista de procesos','business analyst','systems analyst','process analyst','analista de aplicaciones','analista de implementación','analista de negocio','analista de tecnología']};
export function expandAnalystProfile(c:any){
 if(c.analystExpansion===false)return c;
 const unique=(items:string[])=>[...new Map(items.map(x=>[norm(x),x])).values()];
 const existing=c.roleGroups.find((g:any)=>norm(g.name)===norm(ANALYST_GROUP.name));
 const group={name:ANALYST_GROUP.name,terms:unique([...(existing?.terms||[]),...ANALYST_GROUP.terms])};
 return {...c,searchQueries:unique([...ANALYST_QUERIES,...c.searchQueries]),roleGroups:[...c.roleGroups.filter((g:any)=>norm(g.name)!==norm(group.name)),group]};
}
