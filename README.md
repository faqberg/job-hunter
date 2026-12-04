# JobHunter AI

**Agente de búsqueda laboral inteligente con evaluación semántica de ofertas y notificaciones por Telegram.**

![Version](https://img.shields.io/badge/version-1.2.24-blue)
![Node.js](https://img.shields.io/badge/Node.js-22.16%2B-339933?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?logo=playwright&logoColor=white)
![Groq](https://img.shields.io/badge/LLM-Groq-orange)
![Telegram](https://img.shields.io/badge/Telegram-Bot%20API-26A5E4?logo=telegram&logoColor=white)

## Descripción

JobHunter AI es una aplicación CLI desarrollada en Node.js y TypeScript que centraliza la búsqueda de oportunidades laborales, evalúa su compatibilidad con un perfil profesional personalizado mediante un modelo de lenguaje y notifica las recomendaciones a través de Telegram.

A diferencia de un buscador basado únicamente en palabras clave, el sistema analiza las funciones reales del puesto, sus requisitos, las tecnologías involucradas y las competencias transferibles del candidato. Su objetivo es reducir el trabajo manual de revisar publicaciones sin limitar la búsqueda a títulos profesionales convencionales.

El proyecto se encuentra en etapa de MVP funcional, orientado a búsquedas en español y a oportunidades compatibles con candidatos residentes en Argentina. El uso de fuentes automatizadas requiere la autorización correspondiente.

## Funcionalidades

- **Descubrimiento de ofertas:** LinkedIn como fuente predeterminada, con búsquedas configurables y filtro de las últimas 24 horas. Integraciones opcionales con Get on Board y portales ATS (Lever y Greenhouse).
- **Evaluación mediante IA:** integración con Groq para analizar compatibilidad profesional, idioma y restricciones explícitas de elegibilidad. Puntuación de 0 a 100 y explicación de coincidencias y brechas.
- **Perfil profesional enriquecido:** contexto estructurado y editable que incluye experiencia, proyectos, tecnologías, gestión, formación y objetivos profesionales.
- **Prefiltrado liviano:** comprobaciones temporales, geográficas y de duplicados, sin excluir oportunidades por títulos desconocidos o coincidencias insuficientes de palabras clave.
- **Notificaciones:** ranking de recomendaciones y envío por Telegram con enlace directo a la publicación.
- **Persistencia y recuperación:** cola de ofertas pendientes, caché de evaluaciones, historial de notificaciones y escritura atómica de archivos JSON.
- **Control de recursos:** presupuesto de tokens, límites de navegación persistentes y detención ante restricciones de acceso.
- **Reprocesamiento independiente:** posibilidad de evaluar ofertas previamente guardadas o reenviar recomendaciones sin repetir la recopilación.

## Arquitectura

```mermaid
flowchart TD
    A[Fuentes de empleo autorizadas] --> B[Extracción y normalización]
    B --> C[Prefiltrado mínimo y deduplicación]
    C --> D[(Cola persistente)]
    D --> E[Evaluador semántico - Groq]
    F[Perfil profesional enriquecido] --> E
    G[(Caché y presupuesto de tokens)] <--> E
    E --> H{Compatible y elegible}
    H -->|Sí| I[Ranking de recomendaciones]
    H -->|No| J[Registro de descarte]
    I --> K[Telegram Bot API]
    K --> L[(Historial de notificaciones)]
    B --> M[(Auditoría y caché local)]
```

La aplicación separa la obtención de datos, la evaluación y la distribución de resultados. El prefiltrado determinista conserva los casos ambiguos para que el modelo de lenguaje pueda analizar el contenido de la oferta.

### Evaluación semántica

El modelo configurado en esta versión es `qwen/qwen3.8-27b`, consumido mediante la API de Groq. El evaluador produce una respuesta JSON estructurada con puntuación, idioma, elegibilidad y un resumen explicativo. Las restricciones excluyentes deben estar respaldadas por evidencia de la publicación.

El umbral predeterminado es de **60/100**. La ausencia de una tecnología específica se considera una brecha de compatibilidad; no constituye por sí sola una restricción de elegibilidad. Tampoco se descarta automáticamente por seniority o años de experiencia. La puntuación es orientativa, no una probabilidad de contratación.

Los textos extensos pueden recortarse para respetar el tamaño máximo de la solicitud. La calidad de las recomendaciones depende de la descripción recuperada y del contexto profesional configurado.

## Stack tecnológico

| Componente | Tecnología |
| --- | --- |
| Runtime | Node.js 22.16+ |
| Lenguaje | TypeScript (ejecución nativa con type stripping) |
| Navegación web | Playwright + Chromium |
| Inteligencia artificial | Groq API / Qwen |
| Notificaciones | Telegram Bot API |
| Persistencia | Archivos JSON y escrituras atómicas |
| Testing | Node.js Test Runner |
| Contenedores | Docker y Docker Compose (configuración experimental) |

## Instalación

### Requisitos

- Node.js 22.16 o superior y npm.
- Una API key de [Groq](https://console.groq.com/keys).
- Un bot de Telegram creado con [BotFather](https://t.me/BotFather).
- Autorización aplicable para utilizar las fuentes de empleo automatizadas.

Desde la carpeta del repositorio clonado:

```bash
npm install
npx playwright install chromium
```

Crear el archivo de configuración local:

```bash
# Linux / macOS
cp .env.example .env
```

```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

Completar las variables en `.env`:

```dotenv
GROQ_API_KEY=
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
LINKEDIN_HEADLESS=true
JOBHUNTER_SOURCES=linkedin
DATA_DIR=./data
CONFIG_PATH=./config/profile.json
# PROFESSIONAL_PROFILE_PATH=./config/professional-profile.json
```

No se requiere configurar una contraseña de LinkedIn en el archivo `.env`.

### Configuración profesional

| Archivo | Propósito |
| --- | --- |
| `config/profile.json` | Consultas, roles, tecnologías, ubicaciones, frecuencia, score mínimo y fuentes. |
| `config/professional-profile.json` | Contexto detallado enviado al modelo de lenguaje. |
| `.env` | Credenciales y configuración del entorno local. |

El perfil profesional debe personalizarse antes de utilizar el sistema. Contiene siete campos de texto: `experiencia`, `backendYDatos`, `iaAplicada`, `infraestructura`, `proyectos`, `gestionYFormacion` y `objetivosYLimites`. El JSON compacto admite hasta 3.800 bytes UTF-8.

La configuración incorpora búsquedas de liderazgo tecnológico y análisis funcional de manera aditiva. Los valores `leadershipExpansion: false` y `analystExpansion: false` permiten desactivar esas ampliaciones en `config/profile.json`. Revisar también `leadershipContext`, ya que el valor predeterminado está orientado al perfil original del proyecto.

Comprobar la configuración sin realizar llamadas externas:

```bash
npm run profile:check
npm test
```

### Configurar Telegram

1. Enviar `/start` al bot desde Telegram.
2. Ejecutar `npm run telegram:id` para consultar los identificadores de chats privados disponibles.
3. Completar `TELEGRAM_CHAT_ID` en `.env` con el identificador propio.
4. Ejecutar `npm run telegram:test` para comprobar el envío.

### Configurar LinkedIn (solo con autorización)

```bash
npm run linkedin:login
```

El comando abre Chromium para el inicio de sesión manual. Una vez autenticado, seguir las instrucciones de la consola para finalizar. Las ejecuciones posteriores pueden utilizar Chromium sin ventana visible gracias a `LINKEDIN_HEADLESS=true`.

La sesión queda almacenada localmente en `data/linkedin-browser/`. Contiene información sensible y no debe compartirse ni publicarse. Si el sitio solicita verificación o existe una pausa activa, detener la automatización y respetar las restricciones.

## Uso

```bash
# Un ciclo completo, con LinkedIn como única fuente por defecto
npm run once

# Ciclo explícito de LinkedIn, sujeto a los límites conservadores vigentes
npm run linkedin:full

# Ejecución periódica (60 minutos por defecto)
npm start
```

| Comando | Descripción |
| --- | --- |
| `npm run demo` | Muestra una oferta ficticia, sin consultas externas. |
| `npm run dry-run` | Ejecuta la búsqueda y evaluación reales sin enviar notificaciones. Puede consumir tokens. |
| `npm run linkedin:test` | Prueba la recopilación autorizada, sin Groq ni Telegram. |
| `npm run groq:test` | Evalúa una oferta ficticia mediante Groq. Consume tokens. |
| `npm run groq:replay` | Evalúa ofertas guardadas en la auditoría de LinkedIn, reutilizando la caché. |
| `npm run groq:replay -- --force` | Reevalúa las ofertas guardadas sin reutilizar la caché de resultados. |
| `npm run telegram:replay -- --preview` | Previsualiza recomendaciones guardadas sin enviarlas. |
| `npm run telegram:replay` | Envía recomendaciones guardadas que no fueron notificadas anteriormente. |
| `npm run telegram:replay -- --resend` | Reenvía explícitamente recomendaciones anteriores sin borrar el historial. |
| `npm run test` | Ejecuta las pruebas automatizadas locales. |

Para repetir el proceso desde la evaluación de IA hasta Telegram, sin abrir el navegador:

```bash
npm run groq:replay
npm run telegram:replay
```

El replay de Groq aplica los criterios temporales vigentes. El de Telegram reutiliza un informe completo de evaluaciones guardadas, no consume tokens ni verifica nuevamente la vigencia de cada publicación.

Las fuentes adicionales configuradas pueden activarse mediante `JOBHUNTER_SOURCES=all`, siempre que su uso esté autorizado. La configuración predeterminada utiliza exclusivamente LinkedIn.

## Control de recursos y seguridad operativa

| Recurso | Límite local en v1.2.24 |
| --- | ---: |
| Tokens de Groq / ventana móvil de 24 horas | 200.000 |
| Tokens de Groq / minuto | 7.000 |
| Acciones explícitas de navegación / ciclo | 12 |
| Acciones explícitas de navegación / ventana móvil de 24 horas | 24 |
| Páginas de búsqueda / ciclo | 4 |
| Páginas por consulta / ciclo | 1 |
| Intentos de selección por página | 2 |
| Notificaciones / ciclo (predeterminado) | 12 |

Las acciones de navegador no equivalen a solicitudes HTTP. Estos límites son controles locales, no cuotas oficiales de LinkedIn ni garantías de acceso. También se respetan las restricciones efectivas del proveedor de IA, que pueden variar respecto del presupuesto configurado. El contador local de Groq no incluye el uso de la misma cuenta desde otras aplicaciones.

La versión actual reutiliza descripciones completas por identificador exacto, conserva resultados parciales y prioriza consultas menos recientemente visitadas. La cobertura de ofertas puede ser incompleta. Ante verificaciones o respuestas HTTP 403, 429 o 999 detectadas, se detiene la fuente y se registra una pausa de seguridad; no se implementan mecanismos de evasión.

## Estructura del proyecto

```text
jobhunter-ai/
├── config/
│   ├── profile.json
│   └── professional-profile.json
├── src/
│   ├── sources/                 # Adaptadores, navegación, caché y cobertura
│   ├── index.ts                 # Orquestación del ciclo
│   ├── ai.ts                    # Groq, evaluación y presupuesto
│   ├── filter.ts                # Prefiltrado determinista
│   ├── professional-profile.ts  # Validación del contexto profesional
│   ├── profile-expansion.ts     # Ampliación de búsquedas y roles
│   ├── queue.ts                 # Cola persistente y ranking
│   ├── model.ts                 # Normalización e identidad de ofertas
│   ├── store.ts                 # Historial y bloqueo de concurrencia
│   ├── atomic-json.ts           # Persistencia atómica
│   ├── telegram.ts              # Notificaciones
│   ├── groq-replay.ts           # Evaluación de ofertas guardadas
│   └── telegram-replay.ts       # Reenvío de recomendaciones
├── test/                        # Pruebas automatizadas
├── data/                        # Estado local privado (ignorado por Git)
├── .env.example
├── Dockerfile
├── compose.yml
└── package.json
```

### Diagnóstico

| Archivo local | Contenido |
| --- | --- |
| `linkedin-audit.json` | Extracciones de ofertas y motivos de rechazo. |
| `linkedin-coverage.json` | Cobertura de búsquedas y resultados recuperados. |
| `linkedin-navigation-last.json` | Actividad de navegación del último ciclo. |
| `linkedin-status.json` | Estado de restricciones y pausa de seguridad. |
| `linkedin-local-cache.json` | Descripciones completas reutilizables. |
| `groq-state.json` | Caché de evaluaciones y consumo de tokens. |
| `pending-offers.json` | Ofertas pendientes de procesamiento o notificación. |
| `last-cycle.json` | Resultados y métricas del último ciclo completo o parcial. |
| `groq-replay.json` | Resultados de una evaluación de ofertas guardadas. |
| `state.json` | Historial de notificaciones. |

Todos estos archivos se almacenan bajo `DATA_DIR` (por defecto `data/`). No publicar sus contenidos ni borrar el estado de restricciones para forzar nuevas consultas.

## Testing y estado del proyecto

La versión 1.2.24 cuenta con **135 pruebas automatizadas locales aprobadas** en su desarrollo, que cubren normalización, filtros, parsing, elegibilidad, deduplicación, control de presupuesto, persistencia, recuperación y protecciones de navegación.

```bash
npm test
```

Las integraciones con Groq, Telegram y la navegación de LinkedIn se han probado en versiones anteriores. Los cambios de navegación de la versión 1.2.24 todavía requieren validación integral en un entorno real autorizado. El proyecto incluye configuración de Docker, pero su despliegue continuo y la autenticación interactiva de LinkedIn en contenedores no se consideran validados.

## Roadmap

- Clasificación preliminar por lotes mediante IA para reducir el consumo de tokens.
- Integración con alertas oficiales de empleo y otras fuentes autorizadas.
- Métricas de relevancia, cobertura y falsos negativos.
- Panel de configuración y visualización de recomendaciones.
- Validación de despliegue continuo y futura interfaz móvil.

## Privacidad y uso responsable

No publicar `.env`, tokens, cookies, sesiones del navegador, archivos de `data/`, perfiles profesionales privados ni CVs. Antes de hacer público el repositorio, sustituir los perfiles de ejemplo por información ficticia o genérica y revisar los valores de contexto profesional incluidos en el código. El perfil configurado y las descripciones laborales se envían a Groq para su evaluación; las recomendaciones se transmiten a Telegram.

La automatización de LinkedIn puede estar prohibida sin autorización. Consultar sus [condiciones sobre software y extensiones no permitidos](https://www.linkedin.com/help/linkedin/answer/a1341543) antes de utilizar la integración. El inicio de sesión no concede autorización para recopilar datos automáticamente. Se recomienda priorizar fuentes oficiales y autorizadas para cualquier distribución o uso comercial.

JobHunter AI es una herramienta de apoyo a la búsqueda laboral. No realiza postulaciones automáticas ni garantiza oportunidades, exactitud de las puntuaciones o acceso continuo a las fuentes.

---

**JobHunter AI** — Automatización de procesos, inteligencia artificial aplicada e integración de servicios para la búsqueda laboral.
`data/linkedin-coverage.json`, `data/linkedin-audit.json` y `data/last-cycle.json`.
