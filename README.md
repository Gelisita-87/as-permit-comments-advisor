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
