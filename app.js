const STORAGE_KEY = "ai-hub-web-settings";
const HISTORY_KEY = "ai-hub-web-history";
const defaults = {
  mode: "local",
  localUrl: "http://localhost:11434",
  localModel: "llama3.2",
  cloudUrl: "https://api.openai.com/v1",
  cloudModel: "gpt-4o-mini"
};

const elements = {
  conversation: document.querySelector("#conversation"),
  welcome: document.querySelector("#welcome"),
  messages: document.querySelector("#messages"),
  error: document.querySelector("#error-banner"),
  form: document.querySelector("#chat-form"),
  prompt: document.querySelector("#prompt"),
  send: document.querySelector("#send-button"),
  providerLabel: document.querySelector("#provider-label"),
  modelLabel: document.querySelector("#model-label"),
  dialog: document.querySelector("#settings-dialog"),
  settingsForm: document.querySelector("#settings-form"),
  sidebar: document.querySelector("#sidebar"),
  backdrop: document.querySelector("#mobile-backdrop")
};

let settings = { ...defaults, ...readJson(localStorage, STORAGE_KEY, {}) };
let messages = readJson(localStorage, HISTORY_KEY, []);
let busy = false;
let activeSettingsTab = "local";

function readJson(storage, key, fallback) {
  try {
    const value = storage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function saveSettings() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

function persistMessages() {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(messages));
}

function setMode(mode) {
  settings.mode = mode;
  saveSettings();
  document.querySelectorAll(".mode-option").forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });
  const isLocal = mode === "local";
  elements.providerLabel.textContent = isLocal ? "محلي · Ollama" : "سحابي · OpenAI-compatible";
  elements.modelLabel.textContent = isLocal ? settings.localModel : settings.cloudModel;
  document.querySelector(".status-dot").style.background = isLocal ? "var(--mint)" : "var(--accent)";
}

function renderMessages() {
  elements.messages.replaceChildren();
  elements.welcome.hidden = messages.length > 0;
  for (const message of messages) {
    const row = document.createElement("article");
    row.className = `message ${message.role === "user" ? "user" : "assistant"}`;
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = message.role === "user" ? "أ" : "✦";
    const content = document.createElement("div");
    content.className = "message-content";
    content.textContent = message.content;
    row.append(avatar, content);
    elements.messages.append(row);
  }
  elements.conversation.scrollTop = elements.conversation.scrollHeight;
}

function showError(message) {
  elements.error.textContent = message;
  elements.error.hidden = !message;
}

function setBusy(value) {
  busy = value;
  elements.send.disabled = value;
  elements.send.querySelector("span").textContent = value ? "جارٍ..." : "إرسال";
  if (value) {
    const row = document.createElement("article");
    row.className = "message assistant";
    row.id = "typing-indicator";
    row.innerHTML = '<div class="message-avatar">✦</div><div class="message-content typing" aria-label="جارٍ التفكير"><i></i><i></i><i></i></div>';
    elements.messages.append(row);
    elements.conversation.scrollTop = elements.conversation.scrollHeight;
  } else {
    document.querySelector("#typing-indicator")?.remove();
  }
}

function endpoint(base, path) {
  return `${base.trim().replace(/\/+$/, "")}${path}`;
}

async function askLocal(history) {
  const response = await fetch(endpoint(settings.localUrl, "/api/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: settings.localModel,
      messages: history,
      stream: false
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `تعذر الاتصال بـ Ollama (HTTP ${response.status}).`);
  return data.message?.content || "";
}

async function askCloud(history) {
  const apiKey = sessionStorage.getItem("ai-hub-cloud-api-key") || "";
  if (!apiKey) throw new Error("أضف مفتاح API السحابي من إعدادات الاتصال أولًا.");
  const response = await fetch(endpoint(settings.cloudUrl, "/chat/completions"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: settings.cloudModel,
      messages: history,
      temperature: 0.7
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.error?.message || `تعذر الاتصال بمزود الخدمة (HTTP ${response.status}).`;
    throw new Error(detail);
  }
  return data.choices?.[0]?.message?.content || "";
}

async function sendMessage(text) {
  const prompt = text.trim();
  if (!prompt || busy) return;
  showError("");
  messages.push({ role: "user", content: prompt });
  renderMessages();
  persistMessages();
  setBusy(true);
  try {
    const answer = settings.mode === "local"
      ? await askLocal(messages)
      : await askCloud(messages);
    if (!answer.trim()) throw new Error("تعذر الحصول على إجابة. تحقق من النموذج وإعدادات المزود.");
    messages.push({ role: "assistant", content: answer });
    persistMessages();
  } catch (error) {
    showError(error instanceof TypeError
      ? "فشل الاتصال. تحقق من عنوان الخادم وإعدادات CORS في Ollama، أو من اتصال الإنترنت."
      : (error.message || "حدث خطأ غير متوقع أثناء الاتصال."));
  } finally {
    setBusy(false);
    renderMessages();
  }
}

function openSettings() {
  document.querySelector("#local-url").value = settings.localUrl;
  document.querySelector("#local-model").value = settings.localModel;
  document.querySelector("#cloud-url").value = settings.cloudUrl;
  document.querySelector("#cloud-model").value = settings.cloudModel;
  document.querySelector("#api-key").value = sessionStorage.getItem("ai-hub-cloud-api-key") || "";
  setSettingsTab(settings.mode);
  elements.dialog.showModal();
}

function setSettingsTab(tab) {
  activeSettingsTab = tab;
  document.querySelectorAll(".settings-tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.settingsMode === tab);
  });
  document.querySelectorAll(".settings-fields").forEach((panel) => {
    panel.hidden = panel.dataset.panel !== tab;
  });
}

document.querySelectorAll(".mode-option").forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});
document.querySelectorAll("[data-prompt]").forEach((button) => {
  button.addEventListener("click", () => {
    elements.prompt.value = button.dataset.prompt;
    elements.prompt.focus();
    elements.prompt.dispatchEvent(new Event("input"));
  });
});
document.querySelectorAll(".settings-tab").forEach((button) => {
  button.addEventListener("click", () => setSettingsTab(button.dataset.settingsMode));
});

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const value = elements.prompt.value;
  elements.prompt.value = "";
  elements.prompt.style.height = "auto";
  void sendMessage(value);
});
elements.prompt.addEventListener("input", () => {
  elements.prompt.style.height = "auto";
  elements.prompt.style.height = `${Math.min(elements.prompt.scrollHeight, 150)}px`;
});
elements.prompt.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    elements.form.requestSubmit();
  }
});
document.querySelector("#open-settings").addEventListener("click", openSettings);
document.querySelector("#cancel-settings").addEventListener("click", () => elements.dialog.close());
elements.settingsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  settings.localUrl = document.querySelector("#local-url").value.trim().replace(/\/+$/, "") || defaults.localUrl;
  settings.localModel = document.querySelector("#local-model").value.trim() || defaults.localModel;
  settings.cloudUrl = document.querySelector("#cloud-url").value.trim().replace(/\/+$/, "") || defaults.cloudUrl;
  settings.cloudModel = document.querySelector("#cloud-model").value.trim() || defaults.cloudModel;
  const apiKey = document.querySelector("#api-key").value.trim();
  if (apiKey) sessionStorage.setItem("ai-hub-cloud-api-key", apiKey);
  else sessionStorage.removeItem("ai-hub-cloud-api-key");
  saveSettings();
  setMode(settings.mode);
  elements.dialog.close();
});
document.querySelector(".dialog-close").addEventListener("click", () => elements.dialog.close());
document.querySelector("#clear-chat").addEventListener("click", () => {
  if (!messages.length) return;
  messages = [];
  persistMessages();
  showError("");
  renderMessages();
});
document.querySelector("#new-chat").addEventListener("click", () => {
  messages = [];
  persistMessages();
  showError("");
  renderMessages();
  closeMobileMenu();
});
document.querySelector("#mobile-menu").addEventListener("click", () => {
  elements.sidebar.classList.add("open");
  elements.backdrop.classList.add("open");
});
elements.backdrop.addEventListener("click", closeMobileMenu);

function closeMobileMenu() {
  elements.sidebar.classList.remove("open");
  elements.backdrop.classList.remove("open");
}

setMode(settings.mode);
renderMessages();
