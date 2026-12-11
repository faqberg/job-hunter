import {config} from './config.ts';
import {LINKEDIN_SEARCH_GROUPS} from './search-plan.ts';
import {searchUrl} from './sources/linkedin-browser.ts';
const c=config();
console.log(`[LinkedIn] ${c.searchQueries.length*c.linkedin.locations.length} búsquedas; últimas ${c.maxAgeHours} h; sin abrir Chromium ni llamar a Groq/Telegram.`);
for(const [i,q] of c.searchQueries.entries())for(const loc of c.linkedin.locations){
 console.log(`${i+1}. ${LINKEDIN_SEARCH_GROUPS.find(g=>g.query===q)?.name||q}: ${q}`);
 console.log(`   ${searchUrl(q,loc)}`);
}
console.log('Orden inicial; el historial puede rotar el orden en ejecuciones posteriores.');
console.log('El diagnóstico verifica la configuración y las URLs, no la interpretación del operador OR por LinkedIn.');
