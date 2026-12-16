let aiOpen = false,
  aiBusy = false,
  aiMessages = [],
  aiSequence = 0;
const aiPending = new Map();
window.loomAIReceive = (result) => {
  const resolve = aiPending.get(result.requestId);
  if (resolve) {
    aiPending.delete(result.requestId);
    resolve(result);
  }
};
function aiNative(action, payload = {}) {
  if (window.loom) return window.loom.call(action, payload);
  if (window.LoomAndroid) {
    const requestId = ++aiSequence;
    return new Promise((resolve) => {
      aiPending.set(requestId, resolve);
      window.LoomAndroid.call(
        action,
        JSON.stringify({ ...payload, requestId }),
      );
      setTimeout(() => {
        if (aiPending.has(requestId)) {
          aiPending.delete(requestId);
          resolve({
            error:
              "The model took too long. Check your connection and try again.",
          });
        }
      }, 130000);
    });
  }
  return Promise.resolve({
    error: "AI connections are available in the installed Ordinal app.",
  });
}

const emptyChat = $("ai-messages").firstElementChild;
async function openAI() {
  if (state.privateMode) return false;
  aiOpen = true;
  $("ai-panel").hidden = false;
  document.body.classList.add("with-ai");
  call("ai-panel", true);
  $("ai-question").focus();
  const status = await aiNative("ai-status");
  if (!aiOpen) return false;
  const connected = !status.error && status.models?.includes(status.model);
  $("ai-model-name").textContent = connected ? status.model : "Connect Ollama";
  if (!connected && $("modal-backdrop").hidden) aiSettings();
  return connected;
}
function closeAI() {
  aiOpen = false;
  $("ai-panel").hidden = true;
  document.body.classList.remove("with-ai");
  call("ai-panel", false);
}
$("ai-model-name").onclick = () => aiSettings();
async function aiSettings() {
  const body = modal("Ollama connection");
  const intro = document.createElement("p");
  intro.textContent =
    "Connect an Ollama server running an open-source model. Windows can use Ollama on this computer. Android needs an HTTPS Ollama endpoint reachable from your phone, or a local runtime on the phone.";
  const note = document.createElement("p");
  note.className = "connect-note";
  note.textContent = "Checking your connection…";
  const endpointLabel = document.createElement("label");
  endpointLabel.className = "config-label";
  endpointLabel.textContent = "Ollama server";
  const endpointInput = document.createElement("input");
  endpointInput.className = "config-input";
  endpointInput.value = "http://127.0.0.1:11434";
  endpointLabel.append(endpointInput);
  const modelLabel = document.createElement("label");
  modelLabel.className = "config-label";
  modelLabel.textContent = "Installed model name";
  const modelInput = document.createElement("input");
  modelInput.className = "config-input";
  modelInput.placeholder = "For example: qwen3:4b";
  modelLabel.append(modelInput);
  const save = document.createElement("button");
  save.className = "secondary";
  save.textContent = "Save & check connection";
  const hint = document.createElement("p");
  hint.textContent =
    "No API key needed. Page text is attached only when you attach tabs or include the current page. Replies can be inaccurate. Chats stay in this window’s memory until cleared or closed.";
  body.append(intro, note, endpointLabel, modelLabel, save, hint);
  const status = await aiNative("ai-status");
  endpointInput.value = status.endpoint || endpointInput.value;
  modelInput.value = status.model || "";
  note.textContent =
    status.error ||
    "Available models: " + (status.models?.join(", ") || "none installed");
  save.onclick = async () => {
    save.disabled = true;
    const result = await aiNative("ai-config", {
      endpoint: endpointInput.value,
      model: modelInput.value.trim(),
    });
    if (result.error) {
      note.textContent = result.error;
      save.disabled = false;
      return;
    }
    const fresh = await aiNative("ai-status");
    note.textContent =
      fresh.error ||
      "Available models: " + (fresh.models?.join(", ") || "none installed");
    save.disabled = false;
    $("ai-model-name").textContent = fresh.model || "Choose an installed model";
    if (!fresh.error && fresh.models?.includes(fresh.model)) {
      closeModal();
      toast("Model connected.");
    }
  };
}
function message(role, text) {
  const item = document.createElement("div");
  item.className = "ai-message " + role;
  item.textContent = text;
  $("ai-messages").append(item);
  item.scrollIntoView({ block: "end" });
  return item;
}
async function askQuestion(text) {
  if (aiBusy || !text.trim()) return;
  if (
    $("ai-context").checked &&
    new Set([...window.loomContextTabs, state.active]).size > 3
  ) {
    toast("Choose up to three tabs, including this page.");
    return;
  }
  if (!aiMessages.length) $("ai-messages").replaceChildren();
  aiBusy = true;
  $("ai-send").disabled = true;
  $("ai-reset").disabled = true;
  aiMessages.push({ role: "user", content: text.trim() });
  message("user", text.trim());
  $("ai-question").value = "";
  const pending = message("pending", "Thinking…");
  let result;
  try {
    result = await aiNative("ask", {
      messages: aiMessages,
      includePage: $("ai-context").checked,
      contextTabIds: window.loomContextTabs || [],
    });
  } catch {
    result = {
      error: "Could not reach the model. Check your Ollama connection.",
    };
  }
  pending.remove();
  if (result.error) {
    message("error", result.error);
    aiMessages.pop();
  } else {
    aiMessages.push({ role: "assistant", content: result.text });
    message("assistant", result.text);
  }
  aiBusy = false;
  $("ai-send").disabled = false;
  $("ai-reset").disabled = false;
}
$("ai-close").onclick = closeAI;
$("ai-settings").onclick = aiSettings;
$("ai-form").onsubmit = (e) => {
  e.preventDefault();
  askQuestion($("ai-question").value);
};
$("ai-question").onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    askQuestion($("ai-question").value);
  }
};
$("ai-reset").onclick = () => {
  if (aiBusy) return;
  aiMessages = [];
  $("ai-messages").replaceChildren();
  $("ai-messages").append(emptyChat);
  window.loomContextTabs = [];
  $("context-count").textContent = "";
  $("ai-context").checked = false;
};
