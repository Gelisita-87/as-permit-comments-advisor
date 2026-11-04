const $ = (id) => document.getElementById(id);

const disciplinePicker = $("disciplinePicker");
const addDisciplineBtn = $("addDisciplineBtn");
const disciplineChips = $("disciplineChips");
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
const codeEditionInputs = [...document.querySelectorAll('input[name="codeEdition"]')];
const codeCycleWarning = $("codeCycleWarning");
const selectedCodeBanner = $("selectedCodeBanner");
const selectedCodeText = $("selectedCodeText");

const loginOverlay = $("loginOverlay");
const loginUsername = $("loginUsername");
const loginPassword = $("loginPassword");
const loginBtn = $("loginBtn");
const loginError = $("loginError");
const logoutBtn = $("logoutBtn");

let conversationId = null;
let selectedDisciplines = [];
let lastAnalysis = "";
let lastAnalysisData = null;


comments.addEventListener("input", () => {
  charCount.textContent = `${comments.value.length.toLocaleString("es")} caracteres`;
});

function addDiscipline(value) {
  const discipline = String(value || "").trim();
  if (!discipline || selectedDisciplines.includes(discipline)) return;
  if (selectedDisciplines.length >= 8) {
    showError("Puedes agregar hasta 8 disciplinas por consulta.");
    return;
  }
  selectedDisciplines.push(discipline);
  renderDisciplineChips();
  clearError();
}

function removeDiscipline(value) {
  selectedDisciplines = selectedDisciplines.filter(d => d !== value);
  renderDisciplineChips();
}

function renderDisciplineChips() {
  disciplineChips.replaceChildren();

  if (!selectedDisciplines.length) {
    const empty = document.createElement("span");
    empty.className = "discipline-empty";
    empty.textContent = "Aún no has agregado disciplinas.";
    disciplineChips.appendChild(empty);
    return;
  }

  selectedDisciplines.forEach(value => {
    const chip = document.createElement("span");
    chip.className = "discipline-chip";

    const label = document.createElement("span");
    label.textContent = value;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.setAttribute("aria-label", `Quitar ${value}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => removeDiscipline(value));

    chip.append(label, remove);
    disciplineChips.appendChild(chip);
  });
}

addDisciplineBtn.addEventListener("click", () => {
  addDiscipline(disciplinePicker.value);
  disciplinePicker.value = "";
});

disciplinePicker.addEventListener("change", () => {
  if (disciplinePicker.value) {
    addDiscipline(disciplinePicker.value);
    disciplinePicker.value = "";
  }
});

renderDisciplineChips();


function getSelectedCodeEdition() {
  return document.querySelector('input[name="codeEdition"]:checked')?.value || "";
}

function codeEditionLabel(value) {
  if (value === "FBC_2023") return "FBC 2023 — 8th Edition";
  if (value === "FBC_2026") return "FBC 2026 — 9th Edition";
  return "";
}

function updateCodeCycleUI() {
  const selected = getSelectedCodeEdition();
  codeCycleWarning.classList.add("hidden");
  codeCycleWarning.textContent = "";

  if (selected === "FBC_2026") {
    const effective = new Date("2026-12-31T00:00:00");
    if (new Date() < effective) {
      codeCycleWarning.textContent = "FBC 2026 — 9th Edition entra en vigor el 31 de diciembre de 2026. Úsalo antes de esa fecha solo cuando el proyecto requiera análisis prospectivo bajo ese ciclo y confirma su aplicabilidad al permit.";
      codeCycleWarning.classList.remove("hidden");
    }
  }
}

codeEditionInputs.forEach(input => {
  input.addEventListener("change", updateCodeCycleUI);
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

function stripMarkdownArtifacts(text = "") {
  return text
    .replace(/\*\*/g, "")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/`/g, "")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1")
    .trim();
}

function splitComments(text) {
  const cleaned = stripMarkdownArtifacts(text);
  const parts = cleaned.split(/(?=^COMMENT\s+#?[^\n]*$)/gmi).map(x => x.trim()).filter(Boolean);
  return parts.length ? parts : [cleaned];
}

function extractSections(block) {
  const sectionNames = [
    "TRADUCCIÓN",
    "QUÉ SIGNIFICA",
    "QUÉ HACER",
    "PARA CERRARLO",
    "REFERENCIA NORMATIVA",
    "ALERTA"
  ];

  const lines = block.split(/\r?\n/);
  const data = {
    title: lines.shift()?.trim() || "COMMENT",
    topic: "",
    complexity: "",
    risk: "",
    sections: {}
  };

  let active = null;
  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) {
      if (active) data.sections[active] += "\n";
      continue;
    }

    if (/^TEMA\s*:/i.test(trimmed)) {
      data.topic = trimmed.replace(/^TEMA\s*:/i, "").trim();
      continue;
    }
    if (/^COMPLEJIDAD\s*:/i.test(trimmed)) {
      data.complexity = trimmed.replace(/^COMPLEJIDAD\s*:/i, "").trim();
      continue;
    }
    if (/^RIESGO DE RECYCLE\s*:/i.test(trimmed)) {
      data.risk = trimmed.replace(/^RIESGO DE RECYCLE\s*:/i, "").trim();
      continue;
    }

    const found = sectionNames.find(name => new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:`, "i").test(trimmed));
    if (found) {
      active = found;
      const after = trimmed.slice(trimmed.indexOf(":") + 1).trim();
      data.sections[active] = after;
      continue;
    }

    if (active) {
      data.sections[active] += (data.sections[active] ? "\n" : "") + trimmed;
    }
  }

  return data;
}

function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function riskClass(value = "") {
  const v = value.toLowerCase();
  if (v.includes("alto")) return "risk-high";
  if (v.includes("medio")) return "risk-medium";
  return "risk-low";
}

function renderBodyText(container, text) {
  const lines = String(text || "").split(/\n+/).map(x => x.trim()).filter(Boolean);
  const numbered = lines.filter(x => /^\d+\.\s+/.test(x));

  if (numbered.length >= Math.max(1, Math.ceil(lines.length / 2))) {
    const ol = document.createElement("ol");
    ol.className = "advisor-list";
    for (const line of lines) {
      const li = document.createElement("li");
      li.textContent = line.replace(/^\d+\.\s+/, "");
      ol.appendChild(li);
    }
    container.appendChild(ol);
    return;
  }

  for (const line of lines) {
    container.appendChild(makeEl("p", "", line));
  }
}


function complexityIcon(value = "") {
  if (value === "Alta") return "🔴";
  if (value === "Media") return "🟡";
  return "🟢";
}

function renderStructuredAnalysis(data) {
  analysisText.replaceChildren();
  analysisText.className = "analysis-cards";

  if (!data || !Array.isArray(data.comments) || !data.comments.length) {
    throw new Error("El análisis estructurado llegó vacío.");
  }

  for (const item of data.comments) {
    const card = makeEl("article", "comment-card");

    const header = makeEl("div", "comment-header");
    const titleWrap = makeEl("div", "comment-title-wrap");
    titleWrap.appendChild(makeEl("div", "comment-number", `COMMENT ${item.comment_id || ""}`.trim()));
    titleWrap.appendChild(makeEl("h3", "comment-topic", item.topic || "Plan Review Comment"));
    header.appendChild(titleWrap);

    const chips = makeEl("div", "comment-chips");
    chips.appendChild(makeEl("span", "meta-chip complexity-chip", `${complexityIcon(item.complexity)} ${item.complexity}`));
    chips.appendChild(makeEl("span", `meta-chip ${riskClass(item.recycle_risk)}`, `Recycle: ${item.recycle_risk}`));
    header.appendChild(chips);
    card.appendChild(header);

    const sections = [
      ["TRADUCCIÓN", item.translation],
      ["QUÉ SIGNIFICA", item.meaning],
      ["QUÉ HACER", item.actions],
      ["PARA CERRARLO", item.closure_evidence],
      ["REFERENCIA NORMATIVA", item.normative_reference],
      ["ALERTA", item.alert]
    ];

    for (const [name, content] of sections) {
      if (content === null || content === undefined || content === "" || (Array.isArray(content) && !content.length)) continue;

      const safeClass = name.toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, "-");

      const section = makeEl("section", `advisor-section section-${safeClass}`);
      section.appendChild(makeEl("h4", "advisor-section-title", name));

      const body = makeEl("div", "advisor-section-body");
      if (Array.isArray(content)) {
        const ol = document.createElement("ol");
        ol.className = "advisor-list";
        for (const action of content) {
          const li = document.createElement("li");
          li.textContent = action;
          ol.appendChild(li);
        }
        body.appendChild(ol);
      } else {
        body.appendChild(makeEl("p", "", content));
      }

      section.appendChild(body);
      card.appendChild(section);
    }

    analysisText.appendChild(card);
  }
}

function structuredToPlainText(data) {
  if (!data?.comments?.length) return "";

  const chunks = [
    `CODE CYCLE: ${data.code_cycle || ""}`,
    `DISCIPLINAS: ${(data.disciplines || []).join(" | ")}`
  ];

  for (const item of data.comments) {
    const lines = [
      "",
      `COMMENT ${item.comment_id || ""} — ${item.topic || ""}`,
      `COMPLEJIDAD: ${item.complexity || ""}`,
      `RIESGO DE RECYCLE: ${item.recycle_risk || ""}`
    ];

    if (item.translation) lines.push(`TRADUCCIÓN: ${item.translation}`);
    lines.push(`QUÉ SIGNIFICA: ${item.meaning || ""}`);
    lines.push("QUÉ HACER:");
    (item.actions || []).forEach((action, i) => lines.push(`${i + 1}. ${action}`));
    lines.push(`PARA CERRARLO: ${item.closure_evidence || ""}`);
    lines.push(`REFERENCIA NORMATIVA: ${item.normative_reference || ""}`);
    if (item.alert) lines.push(`ALERTA: ${item.alert}`);

    chunks.push(lines.join("\n"));
  }

  return chunks.join("\n");
}

function renderAnalysis(text) {
  analysisText.replaceChildren();
  analysisText.className = "analysis-cards";

  const blocks = splitComments(text);
  for (const block of blocks) {
    const data = extractSections(block);
    const card = makeEl("article", "comment-card");

    const header = makeEl("div", "comment-header");
    const titleWrap = makeEl("div", "comment-title-wrap");
    titleWrap.appendChild(makeEl("div", "comment-number", data.title));
    titleWrap.appendChild(makeEl("h3", "comment-topic", data.topic || "Plan Review Comment"));
    header.appendChild(titleWrap);

    const chips = makeEl("div", "comment-chips");
    if (data.complexity) chips.appendChild(makeEl("span", "meta-chip complexity-chip", data.complexity));
    if (data.risk) chips.appendChild(makeEl("span", `meta-chip ${riskClass(data.risk)}`, `Recycle: ${data.risk}`));
    header.appendChild(chips);
    card.appendChild(header);

    const preferredOrder = [
      "TRADUCCIÓN",
      "QUÉ SIGNIFICA",
      "QUÉ HACER",
      "PARA CERRARLO",
      "REFERENCIA NORMATIVA",
      "ALERTA"
    ];

    for (const name of preferredOrder) {
      const content = data.sections[name]?.trim();
      if (!content) continue;

      const section = makeEl("section", `advisor-section section-${name.toLowerCase().replace(/\s+/g, "-").replace(/[áéíóúñ]/g, "")}`);
      section.appendChild(makeEl("h4", "advisor-section-title", name));
      const body = makeEl("div", "advisor-section-body");
      renderBodyText(body, content);
      section.appendChild(body);
      card.appendChild(section);
    }

    analysisText.appendChild(card);
  }
}

async function checkSession() {
  try {
    const response = await fetch("/api/session", { credentials: "same-origin" });
    const data = await response.json();
    if (data.authenticated || data.authEnabled === false) {
      loginOverlay.classList.add("hidden");
      return true;
    }
  } catch {}
  loginOverlay.classList.remove("hidden");
  setTimeout(() => loginUsername.focus(), 50);
  return false;
}

async function doLogin() {
  loginError.classList.add("hidden");
  loginBtn.disabled = true;

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        username: loginUsername.value,
        password: loginPassword.value
      })
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "No fue posible iniciar sesión.");

    loginPassword.value = "";
    loginOverlay.classList.add("hidden");
  } catch (error) {
    loginError.textContent = error.message;
    loginError.classList.remove("hidden");
  } finally {
    loginBtn.disabled = false;
  }
}

loginBtn?.addEventListener("click", doLogin);
loginPassword?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") doLogin();
});
loginUsername?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") loginPassword.focus();
});

logoutBtn?.addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST", credentials: "same-origin" });
  loginPassword.value = "";
  loginOverlay.classList.remove("hidden");
  loginUsername.focus();
});

analyzeBtn.addEventListener("click", async () => {
  clearError();

  const selectedCodeEdition = getSelectedCodeEdition();
  if (!selectedCodeEdition) {
    showError("Selecciona obligatoriamente el Code Cycle: FBC 2023 — 8th Edition o FBC 2026 — 9th Edition.");
    document.getElementById("codeCycleOptions")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  if (!selectedDisciplines.length) {
    showError("Agrega al menos una disciplina antes de analizar.");
    disciplinePicker.focus();
    return;
  }

  if (!comments.value.trim()) {
    showError("Pega al menos un Plan Review Comment para analizar.");
    comments.focus();
    return;
  }

  selectedCodeText.textContent = codeEditionLabel(selectedCodeEdition);
  selectedCodeBanner.classList.remove("hidden");

  setLoading(true);
  conversationId = null;
  chatHistory.replaceChildren();

  try {
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        codeEdition: selectedCodeEdition,
        disciplines: selectedDisciplines,
        context: context.value,
        comments: comments.value
      })
    });

    const data = await response.json();
    if (response.status === 401) {
      loginOverlay.classList.remove("hidden");
      throw new Error("Tu sesión terminó. Ingresa nuevamente.");
    }
    if (!response.ok) throw new Error(data.error || "Error al analizar.");

    lastAnalysisData = data.analysisData || null;
    lastAnalysis = structuredToPlainText(lastAnalysisData);
    renderStructuredAnalysis(lastAnalysisData);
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
      credentials: "same-origin",
      body: JSON.stringify({
        conversationId,
        codeEdition: getSelectedCodeEdition(),
        disciplines: selectedDisciplines,
        question: text
      })
    });

    const data = await response.json();
    if (response.status === 401) {
      loginOverlay.classList.remove("hidden");
      throw new Error("Tu sesión terminó. Ingresa nuevamente.");
    }
    if (!response.ok) throw new Error(data.error || "Error en la consulta.");

    pending.textContent = stripMarkdownArtifacts(data.answer || "No se recibió respuesta.");
    if (data.sources?.length) {
      const mini = document.createElement("div");
      mini.className = "mini-source-note";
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
  await navigator.clipboard.writeText(stripMarkdownArtifacts(lastAnalysis));
  const old = copyBtn.textContent;
  copyBtn.textContent = "Copiado";
  setTimeout(() => copyBtn.textContent = old, 1200);
});

clearBtn.addEventListener("click", () => {
  context.value = "";
  comments.value = "";
  selectedDisciplines = [];
  renderDisciplineChips();
  disciplinePicker.value = "";
  codeEditionInputs.forEach(input => input.checked = false);
  codeCycleWarning.classList.add("hidden");
  codeCycleWarning.textContent = "";
  selectedCodeBanner.classList.add("hidden");
  selectedCodeText.textContent = "";
  question.value = "";
  analysisText.replaceChildren();
  chatHistory.replaceChildren();
  sourcesList.replaceChildren();
  charCount.textContent = "0 caracteres";
  conversationId = null;
  lastAnalysis = "";
  lastAnalysisData = null;
  resultWrap.classList.add("hidden");
  sourcesWrap.classList.add("hidden");
  loadingState.classList.add("hidden");
  emptyState.classList.remove("hidden");
  copyBtn.disabled = true;
  clearError();
  comments.focus();
});

checkSession();
