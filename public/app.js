const $ = (id) => document.getElementById(id);

const discipline = $("discipline");
const context = $("context");
const comments = $("comments");
const analyzeBtn = $("analyzeBtn");
const clearBtn = $("clearBtn");
const copyBtn = $("copyBtn");
const emptyState = $("emptyState");
const loadingState = $("loadingState");
const resultWrap = $("resultWrap");
const analysisText = $("analysisText");
const errorBox = $("errorBox");
const charCount = $("charCount");
const sourcesWrap = $("sourcesWrap");
const sourcesList = $("sourcesList");
const question = $("question");
const askBtn = $("askBtn");
const chatHistory = $("chatHistory");

let conversationId = null;
let lastAnalysis = "";

comments.addEventListener("input", () => {
  charCount.textContent = `${comments.value.length.toLocaleString("es")} caracteres`;
});

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove("hidden");
}

function clearError() {
  errorBox.textContent = "";
  errorBox.classList.add("hidden");
}

function setLoading(on) {
  analyzeBtn.disabled = on;
  if (on) {
    emptyState.classList.add("hidden");
    resultWrap.classList.add("hidden");
    loadingState.classList.remove("hidden");
  } else {
    loadingState.classList.add("hidden");
  }
}

function renderSources(sources = []) {
  sourcesList.replaceChildren();
  if (!sources.length) {
    sourcesWrap.classList.add("hidden");
    return;
  }

  for (const source of sources) {
    const a = document.createElement("a");
    a.href = source.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = source.title || source.url;
    sourcesList.appendChild(a);
  }
  sourcesWrap.classList.remove("hidden");
}

analyzeBtn.addEventListener("click", async () => {
  clearError();

  if (!comments.value.trim()) {
    showError("Pega al menos un Plan Review Comment para analizar.");
    comments.focus();
    return;
  }

  setLoading(true);
  conversationId = null;
  chatHistory.replaceChildren();

  try {
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        discipline: discipline.value,
        context: context.value,
        comments: comments.value
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Error al analizar.");

    lastAnalysis = data.analysis || "";
    analysisText.textContent = lastAnalysis;
    conversationId = data.conversationId;
    renderSources(data.sources);
    resultWrap.classList.remove("hidden");
    copyBtn.disabled = false;
  } catch (error) {
    emptyState.classList.remove("hidden");
    showError(error.message || "No fue posible completar la consulta.");
  } finally {
    setLoading(false);
  }
});

askBtn.addEventListener("click", sendFollowUp);
question.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") sendFollowUp();
});

async function sendFollowUp() {
  clearError();
  const text = question.value.trim();
  if (!text) return;
  if (!conversationId) {
    showError("Primero analiza los comments para iniciar una consulta.");
    return;
  }

  appendChat(text, "user");
  question.value = "";
  askBtn.disabled = true;

  const pending = appendChat("Consultando…", "ai");

  try {
    const response = await fetch("/api/follow-up", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversationId,
        discipline: discipline.value,
        question: text
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Error en la consulta.");

    pending.textContent = data.answer || "No se recibió respuesta.";
    if (data.sources?.length) {
      const mini = document.createElement("div");
      mini.style.marginTop = "8px";
      mini.style.fontSize = "11px";
      mini.textContent = `Fuentes verificadas: ${data.sources.length}`;
      pending.appendChild(mini);
    }
  } catch (error) {
    pending.textContent = `Error: ${error.message}`;
  } finally {
    askBtn.disabled = false;
  }
}

function appendChat(text, role) {
  const item = document.createElement("div");
  item.className = `chat-item ${role === "user" ? "chat-user" : "chat-ai"}`;
  item.textContent = text;
  chatHistory.appendChild(item);
  item.scrollIntoView({ behavior: "smooth", block: "nearest" });
  return item;
}

copyBtn.addEventListener("click", async () => {
  if (!lastAnalysis) return;
  await navigator.clipboard.writeText(lastAnalysis);
  const old = copyBtn.textContent;
  copyBtn.textContent = "Copiado";
  setTimeout(() => copyBtn.textContent = old, 1200);
});

clearBtn.addEventListener("click", () => {
  context.value = "";
  comments.value = "";
  question.value = "";
  analysisText.textContent = "";
  chatHistory.replaceChildren();
  sourcesList.replaceChildren();
  charCount.textContent = "0 caracteres";
  conversationId = null;
  lastAnalysis = "";
  resultWrap.classList.add("hidden");
  sourcesWrap.classList.add("hidden");
  loadingState.classList.add("hidden");
  emptyState.classList.remove("hidden");
  copyBtn.disabled = true;
  clearError();
  comments.focus();
});
