# AS Permit Comments Advisor — MVP

Aplicación web externa de consulta para Managers que necesitan interpretar Plan Review Comments de Florida sin usar una cuenta de ChatGPT.

## Qué hace

- Cada usuario selecciona su disciplina y pega únicamente los comments que desea consultar.
- Devuelve: traducción, significado, acción concreta, evidencia para cerrar, complejidad y riesgo de recycle.
- Permite preguntas de seguimiento dentro de la misma consulta.
- Puede usar web search desde la API para verificar referencias normativas cuando sea necesario.
- Mantiene visible el aviso de que la salida es AI-assisted guidance y requiere verificación humana/profesional/AHJ.

## Qué NO hace

- No gestiona proyectos.
- No asigna tareas.
- No mezcla comments de distintas disciplinas.
- No declara un comment "approved" o "compliant".
- No reemplaza Architect, Engineer, Contractor, Code Official o AHJ.

## Requisitos

- Node.js 20+
- Una OpenAI API key en el servidor.
- Los usuarios finales NO necesitan cuentas de ChatGPT.

## Instalación local

1. Copia `.env.example` a `.env`.
2. Coloca tu API key:

   OPENAI_API_KEY=sk-...

3. Instala dependencias:

   npm install

4. Inicia:

   npm start

5. Abre:

   http://localhost:3000

## Configuración

`.env`

- `OPENAI_API_KEY`: requerida.
- `OPENAI_MODEL`: por defecto `gpt-6.1-sol`.
- `PORT`: por defecto `3000`.
- `ENABLE_WEB_SEARCH`: `true` o `false`.

La API key permanece en el backend; nunca se expone al navegador.

## Deploy

Este proyecto puede desplegarse en servicios Node como Render, Railway, Fly.io, Azure App Service, AWS o un servidor corporativo.

En producción:
- guarda `OPENAI_API_KEY` como secret/env var del hosting;
- agrega autenticación corporativa si la herramienta no debe ser pública;
- usa HTTPS;
- define políticas internas sobre retención de comments;
- considera rate limiting y logging mínimo de errores;
- evita registrar contenido sensible de proyectos salvo necesidad expresa.

## Arquitectura

Browser
  -> Express server
      -> OpenAI Responses API
          -> optional web search
      -> respuesta al navegador

Las conversaciones de seguimiento se crean por consulta. Este MVP no implementa base de datos ni historial permanente.

## Prompt

Las reglas del Advisor están en `prompt.js` para poder ajustarlas sin modificar el frontend.


## Estado de la versión

**ALPHA-TEST** — versión interna en evaluación.

Prompt development by: **Willy & Geli**


## Visual refresh

UI updated to an Architectural Solutions-inspired graphic environment using the user-provided brand reference: teal `#00283B`, lime `#C3DB61`, light gray `#E8EAEC`, geometric architectural shapes, ALPHA-TEST status, and prompt credit to Willy & Geli.


## V3 — Presentation + Security

This version:
- renders Advisor results as structured visual cards instead of raw Markdown;
- removes visible `**`, `##`, inline Markdown links and similar formatting artifacts;
- keeps verified web sources in a separate Sources area;
- adds internal username/password access;
- uses an HttpOnly signed session cookie with a 12-hour expiration;
- includes basic brute-force protection for login attempts;
- includes a configurable hourly AI-request limit to help control API cost.

Required Render environment variables for secure access:
- `AUTH_ENABLED=true`
- `APP_USERNAME=<internal username>`
- `APP_PASSWORD=<strong password>`
- `SESSION_SECRET=<long random secret>`
- `MAX_REQUESTS_PER_HOUR=50`

For production beyond ALPHA, move to corporate SSO / identity provider rather than shared credentials.


## V4 — Mandatory Florida Code Cycle

Every analysis now requires the Manager to select one code cycle before the API request is allowed:

- `FBC 2023 — 8th Edition` — effective December 31, 2023.
- `FBC 2026 — 9th Edition` — effective December 31, 2026.

The selected edition is sent to the backend and injected into the Advisor instructions and every follow-up request. The prompt expressly prohibits mixing code editions.

Before December 31, 2026, selecting FBC 2026 displays a transition warning in the UI. The application does not independently determine legal applicability to a specific permit; the selected cycle is the Manager-requested analytical framework.


## V4.1 — Transparent Architectural Solutions Logo

The user-provided transparent PNG is now used directly throughout the interface.
Gray logo containers and blend modes were removed so the original brand colors render accurately.


## V4.2 — Structured Outputs

Main comment analysis now uses OpenAI Responses API Structured Outputs with a Zod schema.
The browser no longer depends on parsing free-form model text. Sources remain separate from the analysis cards.
This prevents the prior issue where web sources appeared but the analysis body could render blank.


## V4.3 — Cost / Context Optimization + Multiple Disciplines

Changes:
- compact Master Prompt while preserving the critical Florida permitting rules;
- stable instructions are kept separate from dynamic code cycle, disciplines, context and comments to improve prompt-cache reuse;
- web-search tool definition remains stable, but tool use is AUTO:
  - simple comments can run without web search;
  - code/AHJ/HVHZ/Product Approval/zoning/NEC/NFPA/ASCE/etc. comments can use current verification;
- main output is capped to reduce unnecessary generation;
- follow-up output is capped separately;
- one consultation can now include multiple disciplines;
- disciplines are added as removable chips rather than a single fixed dropdown.

The code cycle remains mandatory and singular: a consultation must be under either FBC 2023 or FBC 2026, never both.
