import "dotenv/config";
import crypto from "crypto";
import express from "express";
import OpenAI from "openai";
import { ADVISOR_INSTRUCTIONS } from "./prompt.js";

const app = express();
const port = Number(process.env.PORT || 3000);
const model = process.env.OPENAI_MODEL || "gpt-6.1-sol";
const enableWebSearch = String(process.env.ENABLE_WEB_SEARCH || "true").toLowerCase() === "true";

const authEnabled = String(process.env.AUTH_ENABLED || "true").toLowerCase() === "true";
const appUsername = process.env.APP_USERNAME || "";
const appPassword = process.env.APP_PASSWORD || "";
const sessionSecret = process.env.SESSION_SECRET || "";
const maxRequestsPerHour = Math.max(5, Number(process.env.MAX_REQUESTS_PER_HOUR || 50));

if (!process.env.OPENAI_API_KEY) console.warn("WARNING: OPENAI_API_KEY is not configured.");
if (authEnabled && (!appUsername || !appPassword || !sessionSecret)) {
  console.warn("WARNING: Authentication is enabled but APP_USERNAME, APP_PASSWORD or SESSION_SECRET is missing.");
}

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));
app.use(express.static("public"));

function clean(value, max = 50000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function safeEqual(a, b) {
  const aa = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (aa.length !== bb.length) return false;
  return crypto.timingSafeEqual(aa, bb);
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const cookies = {};
  for (const pair of header.split(";")) {
    const idx = pair.indexOf("=");
    if (idx < 0) continue;
    const key = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(value);
  }
  return cookies;
}

function signSession(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", sessionSecret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifySession(token) {
  if (!token || !sessionSecret || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", sessionSecret).update(body).digest("base64url");
  if (!safeEqual(sig, expected)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload?.user || !payload?.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function currentUser(req) {
  if (!authEnabled) return { user: "auth-disabled" };
  const token = parseCookies(req).as_session;
  return verifySession(token);
}

function requireAuth(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: "Sesión requerida." });
  req.authUser = user;
  next();
}

// Basic in-memory brute-force protection for ALPHA.
const loginAttempts = new Map();
function loginAllowed(ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const record = loginAttempts.get(ip) || [];
  const recent = record.filter(ts => now - ts < windowMs);
  loginAttempts.set(ip, recent);
  return recent.length < 7;
}
function recordLoginFailure(ip) {
  const record = loginAttempts.get(ip) || [];
  record.push(Date.now());
  loginAttempts.set(ip, record);
}

// Cost protection per authenticated session/IP.
const requestUsage = new Map();
function withinUsageLimit(key) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const record = requestUsage.get(key) || [];
  const recent = record.filter(ts => now - ts < windowMs);
  if (recent.length >= maxRequestsPerHour) {
    requestUsage.set(key, recent);
    return false;
  }
  recent.push(now);
  requestUsage.set(key, recent);
  return true;
}

function collectUrlCitations(value, found = new Map()) {
  if (!value || typeof value !== "object") return found;
  if (value.type === "url_citation" && value.url) {
    found.set(value.url, { url: value.url, title: value.title || value.url });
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

app.get("/api/session", (req, res) => {
  const user = currentUser(req);
  res.json({
    authenticated: Boolean(user),
    authEnabled,
    username: user?.user || null
  });
});

app.post("/api/login", (req, res) => {
  if (!authEnabled) return res.json({ ok: true, authEnabled: false });

  if (!appUsername || !appPassword || !sessionSecret) {
    return res.status(503).json({ error: "El acceso seguro aún no está configurado en el servidor." });
  }

  const ip = req.ip || req.socket.remoteAddress || "unknown";
  if (!loginAllowed(ip)) {
    return res.status(429).json({ error: "Demasiados intentos. Intenta nuevamente más tarde." });
  }

  const username = clean(req.body?.username, 200);
  const password = clean(req.body?.password, 500);

  if (!safeEqual(username, appUsername) || !safeEqual(password, appPassword)) {
    recordLoginFailure(ip);
    return res.status(401).json({ error: "Usuario o contraseña incorrectos." });
  }

  loginAttempts.delete(ip);

  const token = signSession({
    user: appUsername,
    exp: Date.now() + 12 * 60 * 60 * 1000
  });

  const secure = String(process.env.RENDER || "").toLowerCase() === "true" ||
                 String(process.env.NODE_ENV || "").toLowerCase() === "production";

  const cookieParts = [
    `as_session=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=43200"
  ];
  if (secure) cookieParts.push("Secure");

  res.setHeader("Set-Cookie", cookieParts.join("; "));
  res.json({ ok: true, username: appUsername });
});

app.post("/api/logout", (_req, res) => {
  res.setHeader("Set-Cookie", "as_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
  res.json({ ok: true });
});

app.post("/api/analyze", requireAuth, async (req, res) => {
  try {
    const usageKey = `${req.authUser?.user || "user"}:${req.ip || "ip"}`;
    if (!withinUsageLimit(usageKey)) {
      return res.status(429).json({ error: "Se alcanzó el límite temporal de consultas. Intenta nuevamente más tarde." });
    }

    const codeEdition = clean(req.body?.codeEdition, 50);
    const discipline = clean(req.body?.discipline, 100);
    const comments = clean(req.body?.comments);
    const context = clean(req.body?.context, 2000);

    const validCodeEditions = new Set(["FBC_2023", "FBC_2026"]);
    if (!validCodeEditions.has(codeEdition)) {
      return res.status(400).json({ error: "Selecciona un Code Cycle válido antes de analizar." });
    }

    if (!discipline || !comments) {
      return res.status(400).json({ error: "Disciplina y comments son requeridos." });
    }

    const conversation = await client.conversations.create({
      metadata: { app: "as-permit-comments-advisor", discipline, codeEdition }
    });

    const codeLabel = codeEdition === "FBC_2023"
      ? "FBC 2023 — 8th Edition"
      : "FBC 2026 — 9th Edition";

    const input = [
      `CODE CYCLE SELECCIONADO — OBLIGATORIO: ${codeLabel}`,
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
        : error?.status === 429
        ? "La API de IA alcanzó un límite temporal o de facturación."
        : "No fue posible completar el análisis. Revisa la configuración del servidor.";
    res.status(error?.status || 500).json({ error: message });
  }
});

app.post("/api/follow-up", requireAuth, async (req, res) => {
  try {
    const usageKey = `${req.authUser?.user || "user"}:${req.ip || "ip"}`;
    if (!withinUsageLimit(usageKey)) {
      return res.status(429).json({ error: "Se alcanzó el límite temporal de consultas. Intenta nuevamente más tarde." });
    }

    const conversationId = clean(req.body?.conversationId, 200);
    const question = clean(req.body?.question, 10000);
    const codeEdition = clean(req.body?.codeEdition, 50);
    const discipline = clean(req.body?.discipline, 100);

    if (!["FBC_2023", "FBC_2026"].includes(codeEdition)) {
      return res.status(400).json({ error: "La consulta no tiene un Code Cycle válido." });
    }

    if (!conversationId || !question) {
      return res.status(400).json({ error: "No hay una consulta activa o la pregunta está vacía." });
    }

    const response = await client.responses.create({
      model,
      conversation: conversationId,
      instructions: ADVISOR_INSTRUCTIONS,
      input: [{
        role: "user",
        content: `DISCIPLINA: ${discipline || "No especificada"}\n\nPREGUNTA DE SEGUIMIENTO:\n${question}\n\nResponde sin Markdown ni enlaces inline.`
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
  res.json({
    ok: true,
    model,
    webSearch: enableWebSearch,
    auth: authEnabled,
    version: "alpha-v4-code-cycle"
  });
});

app.listen(port, () => {
  console.log(`AS Permit Comments Advisor running at http://localhost:${port}`);
});
