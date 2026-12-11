// v1.2.45: exact, user-approved LinkedIn search plan. Keep the expressions intact:
// LinkedIn receives the entire boolean expression as a single keywords parameter.
export const LINKEDIN_SEARCH_GROUPS=Object.freeze([
 {name:'Backend',query:'Backend OR "Back End" OR Node.js'},
 {name:'IA aplicada',query:'"AI Engineer" OR GenAI OR LLM OR "Inteligencia Artificial"'},
 {name:'Solutions',query:'"Solutions Engineer" OR "Solutions Architect" OR "Forward Deployed Engineer" OR "Integration Engineer"'},
 {name:'Software',query:'"Software Engineer" OR "Software Developer" OR "Full Stack" OR "Product Engineer"'},
 {name:'Arquitectura',query:'"Software Architect" OR "Platform Engineer" OR "Arquitecto de Software"'},
 {name:'Datos y transformación',query:'"Data Engineer" OR "Transformación Digital" OR "Technical Consultant" OR "Implementation Engineer"'},
].map(g=>Object.freeze(g)));
// Apply after the historical profile expansions. Their role groups and assessment
// context remain intact, but their search queries must not leak into the new plan.
// No writes to the user's profile, .env, search history, or local cache.
export function applyLinkedInSearchPlan(c:any){
 return {...c,searchQueries:LINKEDIN_SEARCH_GROUPS.map(g=>g.query),linkedin:{...c.linkedin,locations:['Argentina']}};
}
