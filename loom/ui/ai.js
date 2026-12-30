let aiOpen = false,
  aiBusy = false,
  aiMessages = [],
  aiSequence = 0;
const aiPending = new Map();
let aiCurrentPage = null;
const aiAttachmentUrls = new Map();
function updateAIContext() {
  const current = activeTab();
  if (aiCurrentPage?.id !== current?.id || aiCurrentPage?.url !== current?.url)
    aiCurrentPage = null;
  $("ai-context").checked = !!aiCurrentPage;
  if(window.LoomAndroid){ $("ai-attachments").hidden=true; $("compare-tabs").hidden=true; return []; }
  window.loomContextTabs = (window.loomContextTabs || []).filter((id) =>
    state.tabs.some((tab) => tab.id === id && !tab.sleeping && aiAttachmentUrls.get(id) === tab.url)
  );
  $("context-count").textContent = window.loomContextTabs.length || "";
  const ids = [...new Set([...window.loomContextTabs, ...(aiCurrentPage ? [aiCurrentPage.id] : [])])];
  const chips = $("ai-attachments");
  chips.replaceChildren();
  chips.hidden = !ids.length;
  for (const id of ids) {
    const tab = state.tabs.find((tab) => tab.id === id);
    if (!tab?.url) continue;
    const chip = document.createElement("button");
    chip.type = "button";
    chip.textContent = (tab.title || tab.url) + " ×";
    chip.title = tab.url;
    chip.setAttribute("aria-label", "Remove " + (tab.title || tab.url));
    chip.onclick = () => {
      aiAttachmentUrls.delete(id);
      if (aiCurrentPage?.id === id) aiCurrentPage = null;
      updateAIContext();
      $("ai-question").focus();
    };
    chips.append(chip);
  }
  $("compare-tabs").hidden = ids.length < 2 || ids.length > 3;
  return ids;
}
function attachCurrentPage() {
  const current = activeTab();
  aiCurrentPage = current?.url ? { id: current.id, url: current.url } : null;
  updateAIContext();
}
function clearAIContext() {
  aiCurrentPage = null;
  aiAttachmentUrls.clear();
  updateAIContext();
}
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
      }, action === "ai-local-prompt" ? 600000 : 130000);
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
  if (window.LoomAndroid) {
    $("ai-model-name").textContent = "Substrate Local Model";
    $("ai-question").maxLength = 1000;
    return false; // never auto-send from address bar
  }
  const status = await aiNative("ai-status");
  if (!aiOpen) return false;
  const connected = !status.error && status.models?.includes(status.model);
  $("ai-model-name").textContent = connected ? status.model : window.loom ? "Connect a model" : "Connect Ollama";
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
  if (window.LoomAndroid) {
    const body = modal("Local model");
    const info = document.createElement("p");
    info.textContent = "Install Substrate Local Model for Android and import the verified model once. Ask opens its review screen; only your typed question is supplied. No pages, history, earlier messages or online fallback. Local inference can be slow and inaccurate.";
    body.append(info);
    return;
  }
  const body = modal(window.loom ? "Ask model" : "Ollama connection");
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
    "No API key needed. Page text is attached to the next panel question only, when you attach tabs or include the current page. Replies can be inaccurate. Chats stay in this window’s memory until cleared or closed.";
  body.append(intro, note, endpointLabel, modelLabel, save, hint);
  const status = await aiNative("ai-status");
  endpointInput.value = status.endpoint || endpointInput.value;
  modelInput.value = status.ollamaModel || (status.provider === "local" ? "" : status.model) || "";
  note.textContent =
    status.error ||
    "Available models: " + (status.models?.join(", ") || "none installed");
  if (window.loom && status.localSupported) {
    const localNote = document.createElement("p");
    localNote.textContent = "Free built-in Qwen2.5-Coder 1.5B, Windows x64. Runs on your CPU; no Ollama or API key. Explicit initial download (~1.2 GB), shared with other Substrate apps. Only Ask questions and explicitly attached pages are used. Small model answers may be inaccurate.";
    const local = document.createElement("button");
    local.className = "secondary";
    local.type = "button";
    local.textContent = "Checking local model…";
    local.disabled = true;
    body.prepend(localNote, local);
    const localStatus = async () => {
      const info = await aiNative("ai-local-status");
      local.textContent = info.downloaded ? "Use built-in local model" : "Download built-in local model";
      local.disabled = !!info.installing;
      return info;
    };
    let info = await localStatus();
    local.onclick = async () => {
      local.disabled = true;
      save.disabled = true;
      try {
        if (!info.downloaded) {
          local.textContent = "Downloading and verifying…";
          const result = await aiNative("ai-local-install", "download");
          if (result.error) throw Error(result.error);
          info = await localStatus();
          note.textContent = "Download ready. Select Use built-in local model to switch.";
          return;
        }
        const result = await aiNative("ai-local-select", "local");
        if (result.error) throw Error(result.error);
        $("ai-model-name").textContent = "Qwen2.5-Coder-1.5B (Local)";
        closeModal();
        toast("Local model selected.");
      } catch (error) { note.textContent = error.message; }
      finally { save.disabled = false; local.disabled = false; }
    };
  }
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
async function askQuestion(text, useAttachments = true) {
  if (state.privateMode || aiBusy || !text.trim()) return;
  if (window.LoomAndroid && text.trim().length > 1000) { toast("Use at most 1000 characters."); return; }
  const ids = !window.LoomAndroid && useAttachments ? updateAIContext() : [];
  if (ids.length > 3) {
    toast("Choose up to three tabs, including this page.");
    return;
  }
  const contextTabUrls = Object.fromEntries(
    state.tabs.filter((tab) => ids.includes(tab.id)).map((tab) => [tab.id, tab.url]),
  );
  if (useAttachments) clearAIContext();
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
    result = window.LoomAndroid ? await aiNative("ai-local-prompt", { prompt: text.trim() }) : await aiNative("ask", {
      messages: aiMessages,
      includePage: false,
      contextTabIds: ids,
      contextTabUrls,
    });
  } catch {
    result = {
      error: window.loom ? "Could not reach the selected model. Check model settings." : "Local model did not return an answer.",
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
  clearAIContext();
};

$("ai-context").onchange = () => {
  if ($("ai-context").checked) attachCurrentPage();
  else {
    aiCurrentPage = null;
    updateAIContext();
  }
};
$("compare-tabs").onclick = () => {
  const count = updateAIContext().length;
  if (count < 2 || count > 3) return;
  $("ai-question").value = "Compare these pages. What do they agree and disagree on? Name the source for each key point.";
  $("ai-question").focus();
};
