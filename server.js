import "dotenv/config";
import express from "express";
import OpenAI from "openai";
import { ADVISOR_INSTRUCTIONS } from "./prompt.js";

const app = express();
const port = Number(process.env.PORT || 3000);
const model = process.env.OPENAI_MODEL || "gpt-6.1-sol";
const enableWebSearch = String(process.env.ENABLE_WEB_SEARCH || "true").toLowerCase() === "true";

if (!process.env.OPENAI_API_KEY) {
  console.warn("WARNING: OPENAI_API_KEY is not configured.");
}

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.use(express.json({ limit: "1mb" }));
app.use(express.static("public"));

function clean(value, max = 50000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function collectUrlCitations(value, found = new Map()) {
  if (!value || typeof value !== "object") return found;
  if (value.type === "url_citation" && value.url) {
    found.set(value.url, {
      url: value.url,
      title: value.title || value.url,
    });
  }
  if (Array.isArray(value)) {
    for (const item of value) collectUrlCitations(item, found);
  } else {
    for (const item of Object.values(value)) collectUrlCitations(item, found);
  }
  return found;
}

function tools() {
  return enableWebSearch ? [{ type: "web_search" }] : undefined;
}

app.post("/api/analyze", async (req, res) => {
  try {
    const discipline = clean(req.body?.discipline, 100);
    const comments = clean(req.body?.comments);
    const context = clean(req.body?.context, 2000);

    if (!discipline || !comments) {
      return res.status(400).json({ error: "Disciplina y comments son requeridos." });
    }

    const conversation = await client.conversations.create({
      metadata: { app: "permit-comments-advisor", discipline }
    });

    const input = [
      `DISCIPLINA SELECCIONADA: ${discipline}`,
      context ? `CONTEXTO OPCIONAL PROPORCIONADO POR EL USUARIO:\n${context}` : "",
      `COMMENTS A ANALIZAR:\n${comments}`,
      "",
      "Analiza únicamente lo necesario para resolver las dudas de estos comments dentro de la disciplina seleccionada."
    ].filter(Boolean).join("\n\n");

    const response = await client.responses.create({
      model,
      conversation: conversation.id,
      instructions: ADVISOR_INSTRUCTIONS,
      input: [{ role: "user", content: input }],
      tools: tools()
    });

    const sources = [...collectUrlCitations(response.output).values()];

    res.json({
      analysis: response.output_text || "No se recibió texto de análisis.",
      conversationId: conversation.id,
      sources
    });
  } catch (error) {
    console.error(error);
    const message =
      error?.status === 401
        ? "La API key no es válida o no está configurada."
        : "No fue posible completar el análisis. Revisa la configuración del servidor.";
    res.status(error?.status || 500).json({ error: message });
  }
});

app.post("/api/follow-up", async (req, res) => {
  try {
    const conversationId = clean(req.body?.conversationId, 200);
    const question = clean(req.body?.question, 10000);
    const discipline = clean(req.body?.discipline, 100);

    if (!conversationId || !question) {
      return res.status(400).json({ error: "No hay una consulta activa o la pregunta está vacía." });
    }

    const response = await client.responses.create({
      model,
      conversation: conversationId,
      instructions: ADVISOR_INSTRUCTIONS,
      input: [{
        role: "user",
        content: `DISCIPLINA: ${discipline || "No especificada"}\n\nPREGUNTA DE SEGUIMIENTO:\n${question}`
      }],
      tools: tools()
    });

    const sources = [...collectUrlCitations(response.output).values()];

    res.json({
      answer: response.output_text || "No se recibió respuesta.",
      sources
    });
  } catch (error) {
    console.error(error);
    res.status(error?.status || 500).json({
      error: "No fue posible responder la pregunta de seguimiento."
    });
  }
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, model, webSearch: enableWebSearch });
});

app.listen(port, () => {
  console.log(`Permit Comments Advisor running at http://localhost:${port}`);
});
