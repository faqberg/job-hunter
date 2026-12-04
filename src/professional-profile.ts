import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
export const PROFILE_MAX_BYTES=3800;
export const PROFILE_FIELDS=['experiencia','backendYDatos','iaAplicada','infraestructura','proyectos','gestionYFormacion','objetivosYLimites'] as const;
export type ProfessionalProfile=Record<typeof PROFILE_FIELDS[number],string>;
export function validateProfessionalProfile(value:unknown):ProfessionalProfile {
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Perfil profesional inválido: se esperaba un objeto JSON');
 const p=value as Record<string,unknown>;
 if(Object.keys(p).some(k=>!PROFILE_FIELDS.includes(k as typeof PROFILE_FIELDS[number])))throw new Error('Perfil profesional: campos desconocidos');
 for(const key of PROFILE_FIELDS)if(typeof p[key]!=='string'||!(p[key] as string).trim())throw new Error(`Perfil profesional: falta ${key}`);
 const result=Object.fromEntries(PROFILE_FIELDS.map(k=>[k,(p[k] as string).trim()])) as ProfessionalProfile;
 if(Buffer.byteLength(JSON.stringify(result),'utf8')>PROFILE_MAX_BYTES)throw new Error(`Perfil profesional supera ${PROFILE_MAX_BYTES} bytes UTF-8; resumí el contenido sin perder evidencia relevante`);
 return result;
}
export function readProfessionalProfile(path='config/professional-profile.json'):ProfessionalProfile {
 return validateProfessionalProfile(JSON.parse(readFileSync(resolve(path),'utf8').replace(/^\uFEFF/,'')));
}
