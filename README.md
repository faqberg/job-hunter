# JobHunter AI v1.2.1
Node.js 22.16+ / TypeScript nativo. Uso personal; LinkedIn mediante navegador con sesión persistente, Groq, Telegram y fuentes ATS. LinkedIn prohíbe la automatización sin autorización: https://www.linkedin.com/help/linkedin/answer/a1341543 . Usá el modo automatizado solamente si tenés autorización aplicable. Iniciar sesión no elimina límites ni garantiza acceso. No se implementan evasión, proxies, CAPTCHA automático ni APIs privadas.

## Actualización desde 1.1 (Windows)
1. Detener el proceso anterior con Ctrl+C. Extraer ZIP a carpeta nueva, por ejemplo `jobhunter-ai-1.2`.
2. Copiar `.env` anterior a la carpeta nueva (no publicar sus secretos). Conservar `data/state.json` y `data/groq-state.json` si existen. No copiar `worker.lock`. Revisar cambios en `config/profile.json` antes de copiar configuraciones antiguas.
3. En PowerShell dentro de la carpeta nueva:
   ```powershell
   npm install
   npx playwright install chromium
   npm test
   ```
   Si no tenés `.env`, ejecutar `Copy-Item .env.example .env` y completar `GROQ_API_KEY`, `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`. Groq usa el mismo modelo y presupuesto de la versión anterior.
4. Esperar a que cualquier limitación anterior de LinkedIn haya terminado; no cambiar de sesión para evadirla. Confirmar acceso normal en el navegador. Con autorización para automatizar, ejecutar `npm run linkedin:login`. Iniciar sesión personalmente en Chromium (incluido 2FA), regresar a la terminal cuando se vea el feed y presionar Enter. No cerrar la ventana antes de Enter. La sesión queda guardada en `data/linkedin-browser/`; no contiene una contraseña configurada por el programa, pero sí cookies y otros datos sensibles. No copiarla a Git, nube o terceros. Proteger el acceso al equipo.
5. `npm run linkedin:test` prueba solo LinkedIn, sin Groq o Telegram. `npm run groq:test` y `npm run telegram:test` prueban sus respectivas conexiones.
6. `npm run dry-run` consulta todas las fuentes, consume Groq si hay candidatos y no notifica. `npm run once` realiza un ciclo real. `npm start` ejecuta cada 60 minutos. Ctrl+C detiene.

## LinkedIn
- Se usa exclusivamente la interfaz web de empleos autenticada mediante Playwright. La búsqueda solicita las últimas 24 h. La extracción depende de los elementos visibles del sitio: si cambian, puede requerir ajustes.
- Paginación automática de hasta 3 páginas por búsqueda cuando el contador o los controles visibles lo indican. `linkedin.autoPagination: false` restaura el límite explícito `pagesPerQuery`. El presupuesto `maxDetailsPerRun` (21 por defecto, máximo 50) sigue limitando clics y detalles por separado. No garantiza cobertura completa de resultados.
- Para LinkedIn se acepta la pertenencia al filtro de 24 h cuando la URL de búsqueda y el detalle conservan el filtro y el ID coincide. `recentSearchAt` documenta la observación, no la fecha original. Se conserva `publishedAt` si puede extraerse, incluso cuando el filtro admite una republicación. Las demás fuentes siguen exigiendo fecha de publicación dentro de 24 h.
- HTTP 403/429/999 y verificaciones detectadas detienen la fuente. El archivo `data/linkedin-status.json` registra una pausa mínima de 24 h (o mayor según Retry-After). No eliminar para forzar reintentos. Si persiste, contactar LinkedIn y usar alertas de empleo autorizadas. Si vence la sesión, repetir login cuando no exista pausa activa.
- LinkedIn es siempre la primera fuente. Si falla, el ciclo queda parcial; las otras fuentes continúan. No se intenta una segunda identidad o endpoint alternativo.
- Desde v1.2.17 el valor por defecto, si no existe la variable, es headless. Si tu `.env` ya contiene `LINKEDIN_HEADLESS=false`, reemplazalo por `LINKEDIN_HEADLESS=true` para ejecución sin ventana después de validar una sesión en el mismo entorno. `linkedin:login` siempre abre una ventana. No se garantiza funcionamiento en VPS. Dockerfile actualizado con Chromium; el login interactivo no está implementado en Docker headless, por lo que se recomienda Windows en esta versión. No transferir cookies entre equipos.

## Diagnóstico y filtros
`data/last-cycle.json` contiene títulos, enlaces, fechas y razones del filtrado local de la última ejecución, incluso dry-run. El filtro temporal se evalúa primero. Se amplió la lista de títulos; el resto de criterios deterministas y la confirmación de idioma/análisis de Groq siguen como en v1.1. No es un motor semántico completo todavía. `config/profile.json` define roles, tecnologías, ubicaciones, modalidad, exclusiones, fuentes y frecuencia. La ventana de 24 h y el español son obligatorios.

`data/state.json` conserva notificaciones exitosas; `data/groq-state.json` conserva uso y caché. No se guardan claves en el ZIP ni se requieren credenciales LinkedIn en `.env`. `.env` y `data/` están excluidos de Git.

## Validación
Pruebas automatizadas locales de filtros, parsing, presupuesto, cooldown y deduplicación. No se verificó una sesión real ni el DOM actual de LinkedIn en el entorno de generación. La prueba de integración requiere tu equipo y acceso autorizado. No es un producto comercial listo para distribuir; revisar permisos de datos y uso de fuentes antes de distribuir.

## Cambios v1.2.1

- LinkedIn: reconoce `/jobs/search-results/`, abre el detalle seleccionado en la interfaz de resultados observada, mantiene cooldown y no sortea restricciones. Guarda `data/linkedin-audit.json` con campos y motivos de extracción. Selectores nuevos son provisionales hasta prueba real.
- Las ofertas promocionadas y republicadas se admiten si pertenecen al filtro de últimas 24 h de LinkedIn (v1.2.10).
- Junior, SSR y Senior no excluyen ni bonifican por sí solos. Pasantías/trainee siguen excluidas. El prefiltrado admite títulos no estándar con dos tecnologías distintas coincidentes. Groq asigna el score definitivo; mínimo 60. El idioma, antigüedad, modalidad, ubicación e inglés excluyente siguen siendo restricciones.
- Para actualizar, conservar `.env` y `data` (privados) de la instalación previa. No reemplazar `config/profile.json` si contiene personalizaciones sin revisar diferencias. Ejecutar `npm test`, `npm run groq:test`, `npm run linkedin:test`; adjuntar `data/linkedin-audit.json` si falla (revisar antes de compartir).

## Actualización incremental v1.2.17
Extraer sobre la instalación 1.2.16, con el proceso detenido. No reemplazar `.env`, `config/profile.json` ni `data/`. El nuevo `config/professional-profile.json` contiene el perfil profesional ampliado, editable; siete campos de texto, máximo 3800 bytes JSON UTF-8 compacto. `PROFESSIONAL_PROFILE_PATH` permite elegir otro archivo. `npm run profile:check` muestra localmente el contexto y tamaño de una solicitud de ejemplo sin llamadas externas. El perfil se envía a Groq al evaluar ofertas; no incluir secretos ni datos privados innecesarios. Se conserva el resumen anterior y la configuración de filtros. El cuerpo serializado de la solicitud queda por debajo de 8900 bytes, y las descripciones extensas se recortan por el medio para conservar ambos extremos. La caché se invalida naturalmente por cambio de prompt, sin borrar el presupuesto ni el historial. El límite de tokens diario y por minuto no cambia. No se garantiza que headless funcione en una sesión real: si se exige verificación, seguir las protecciones y el login manual.

## Actualización incremental v1.2.18 (criterio semántico)
Detener el proceso con Ctrl+C y extraer el parche sobre la instalación 1.2.17. No reemplaza `.env`, configuración profesional ni datos. Ejecutar `npm test`, luego `npm run groq:replay` para probar con la auditoría guardada (puede consumir tokens; no abre navegador ni envía mensajes). `npm run once` realiza un ciclo real.

- El prefiltrado de producción solo rechaza fecha no acreditada/fuera de 24 h, modalidad explícitamente excluida y ubicación no remota claramente fuera de zona. Los títulos, tecnologías e idioma estadístico son diagnósticos, no filtros de exclusión. El evaluador anterior se conserva únicamente para las pruebas históricas y la demo ficticia.
- Groq decide idioma español, elegibilidad geográfica/modalidad e inglés obligatorio, y compatibilidad profesional. El resultado real exige `eligible`, `spanish` y score >= mínimo configurado. No excluye por seniority; conserva el perfil ampliado. El cuerpo serializado queda por debajo de 9700 bytes; se sigue recortando el medio de textos largos. La caché se renueva por el cambio de prompt.
- Presupuesto local móvil: 200000 tokens/24 h; se conserva el registro anterior y la reserva estimada antes de cada llamada. Límite local por minuto: 7000 tokens. El proveedor puede imponer límites diferentes y las solicitudes externas a JobHunter no se contabilizan. No se promete agotar exactamente la cuota.
- `data/pending-offers.json` conserva ofertas completas pendientes en ciclos reales. Las pendientes se evalúan primero; si se alcanza el límite o hay error, permanecen hasta el próximo ciclo mientras estén vigentes. Se ordenan recomendaciones por score antes de notificar; `maxNotificationsPerRun` no limita evaluaciones. El dry-run simula la cola sin modificarla ni notificar. `last-cycle.json` registra resultados, motivos y pendientes. El replay de Telegram sigue leyendo decisiones guardadas sin llamar a Groq.
- Deduplicación de notificaciones por ID/fuente o URL exacta, no por título y empresa. Puede haber duplicados entre portales si las URLs difieren. El presupuesto y la cobertura de LinkedIn no cambian; no se introducen mecanismos para evadir controles del proveedor. Usar solo con autorización.
- Validación: 114 tests locales, demo y construcción de solicitudes sobre auditoría guardada. No hubo llamadas reales a Groq, LinkedIn o Telegram durante el desarrollo.

## Actualización incremental v1.2.19
Por defecto solo se consulta y evalúa LinkedIn. Las ofertas pendientes de otros portales se conservan en la cola, pero no se evalúan ni notifican mientras estén suspendidas. Para reactivar las fuentes habilitadas en tu configuración, agregar `JOBHUNTER_SOURCES=all` al `.env`; para volver al modo solo LinkedIn, quitar esa variable o usar `JOBHUNTER_SOURCES=linkedin`. El historial y el presupuesto de Groq se conservan. La consola identifica fuente, ID, título y resultado de cada evaluación (incluida caché). No se modifica la cobertura ni los límites de LinkedIn. `last-cycle.json` indica el modo y la cantidad de pendientes suspendidas. Los comandos de prueba y replay mantienen su comportamiento.

### 1.2.21 — Ciclo amplio de LinkedIn

`npm run linkedin:full` ejecuta una sola vez LinkedIn → Groq → Telegram, sin el límite fijo de descripciones. Recorre páginas según la evidencia visible (máximo de seguridad 20 por búsqueda), deduplica IDs y conserva el informe de cobertura. No garantiza extraer todos los resultados del portal: respeta bloqueos, sesión, pausas y selección segura de tarjetas. No uses el modo contra restricciones del sitio. El comando ignora otras fuentes, conserva sus pendientes, evalúa también ofertas notificadas y evita reenviarlas. La evaluación admite presencialidad local, separa brechas técnicas de restricciones explícitas y conserva el presupuesto de Groq. `--force-groq` es opcional para omitir caché. `npm run once` mantiene el límite configurado original. Revisar `data/linkedin-coverage.json`, `data/linkedin-audit.json` y `data/last-cycle.json`.

### Actualización 1.2.31: reclasificación local

`npm run replay:reclassify` aplica la política actual al informe completo `data/groq-replay.json` y envía las recomendaciones vigentes que todavía no fueron notificadas. `npm run replay:reclassify -- --preview` permite revisar sin enviar. El resultado queda en `data/groq-replay-reclassified.json`; no se sobrescribe el informe original ni se consulta Groq o LinkedIn. Para nuevas evaluaciones, `npm run replay:send` conserva su funcionamiento.

Con el umbral regular predeterminado de 60, las ofertas en español, elegibles y vigentes con 40–59 puntos se clasifican como exploratorias, independientemente del potencial estimado por la IA. El potencial es informativo. Se respetan exclusiones, límites e historial. La prioridad local por título de tarjetas se utiliza para ordenar clics de selección, no para descartar ofertas; no aumenta los presupuestos de navegación.
