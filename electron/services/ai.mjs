import { buildSystemPrompt } from "./ai-prompt.mjs";
import { z } from "zod";
import { getProviderKey, normalizeOllamaUrl, publicSettings } from "./settings.mjs";

const OPENROUTER_URL = "https://openrouter.ai/api/v1";
const GATEWAY_URL = "https://ai-gateway.vercel.sh/v1";
const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";

export const PROVIDERS = [
  {
    id: "ollama",
    name: "Ollama",
    subtitle: "Free models running on this PC",
    requiresKey: false,
    docsUrl: "https://ollama.com/download",
    hint: "Install Ollama, then run `ollama pull qwen2.5-coder:7b`.",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    subtitle: "Free hosted models",
    requiresKey: true,
    docsUrl: "https://openrouter.ai/keys",
    hint: "Free model IDs end in :free and share a daily request limit.",
  },
  {
    id: "gateway",
    name: "Vercel AI Gateway",
    subtitle: "Premium hosted models",
    requiresKey: true,
    docsUrl: "https://vercel.com/ai-gateway/api-keys",
    hint: "Paid gateway key with the strongest hosted models.",
  },
];

const CATALOG = [
  { id: "qwen2.5-coder:7b", name: "Qwen2.5 Coder 7B", provider: "ollama", free: true, note: "Recommended local model" },
  { id: "qwen2.5-coder:1.5b", name: "Qwen2.5 Coder 1.5B", provider: "ollama", free: true, note: "Fast, small local model" },
  { id: "llama3.2:3b", name: "Llama 3.2 3B", provider: "ollama", free: true, note: "General local assistant" },
  { id: "qwen3:4b", name: "Qwen3 4B", provider: "ollama", free: true, note: "Balanced reasoning locally" },
  { id: "qwen/qwen3-coder:free", name: "Qwen3 Coder", provider: "openrouter", free: true, note: "Free on OpenRouter" },
  { id: "deepseek/deepseek-r1:free", name: "DeepSeek R1", provider: "openrouter", free: true, note: "Free on OpenRouter" },
  { id: "z-ai/glm-4.5-air:free", name: "GLM 4.5 Air", provider: "openrouter", free: true, note: "Free on OpenRouter" },
  { id: "moonshotai/kimi-k2:free", name: "Kimi K2", provider: "openrouter", free: true, note: "Free on OpenRouter" },
  { id: "meta-llama/llama-3.3-70b-instruct:free", name: "Llama 3.3 70B", provider: "openrouter", free: true, note: "Free on OpenRouter" },
  { id: "openai/gpt-5.3", name: "GPT-5.3", provider: "gateway", free: false, note: "Premium via AI Gateway" },
  { id: "anthropic/claude-sonnet-4.5", name: "Claude Sonnet 4.5", provider: "gateway", free: false, note: "Premium via AI Gateway" },
  { id: "google/gemini-2.5-flash", name: "Gemini 2.5 Flash", provider: "gateway", free: false, note: "Fast via AI Gateway" },
];

const chatSchema = z.object({
  requestId: z.string().min(1).max(80),
  provider: z.enum(["ollama", "openrouter", "gateway"]).optional(),
  model: z.string().max(120).optional(),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(40_000) }))
    .min(1)
    .max(40),
  context: z
    .array(
      z.object({
        title: z.string().max(300),
        url: z.string().max(2000),
        description: z.string().max(2000).optional(),
        text: z.string().max(12_000).optional(),
        selection: z.string().max(6_000).optional(),
      }),
    )
    .max(3)
    .optional(),
  skill: z.object({ name: z.string().max(60), instruction: z.string().max(600) }).optional(),
  project: z.object({ name: z.string().max(80), instruction: z.string().max(2000) }).optional(),
  agent: z.boolean().optional(),
  temperature: z.number().min(0).max(1.5).optional(),
}).superRefine((value, ctx) => {
  const messageBytes = value.messages.reduce((total, message) => total + message.content.length, 0);
  const contextBytes = (value.context ?? []).reduce((total, page) => total + (page.text?.length ?? 0) + (page.selection?.length ?? 0) + (page.description?.length ?? 0), 0);
  if (messageBytes > 120_000) ctx.addIssue({ code: "custom", message: "Conversation input is too large." });
  if (contextBytes > 30_000) ctx.addIssue({ code: "custom", message: "Attached page context is too large." });
});

function describeError(error, provider) {
  const message = String(error?.message ?? error ?? "");
  if (/401|403|unauthorized|invalid api key|authentication|user not found/i.test(message)) {
    if (provider === "openrouter") return "Your OpenRouter key was rejected. Update it in Settings.";
    return "Your AI Gateway key was rejected. Update it in Settings.";
  }
  if (/429|rate limit|quota/i.test(message)) {
    if (provider === "openrouter")
      return "OpenRouter is rate limiting free models right now. Try again shortly or pick another model.";
    return "The AI provider is rate limiting requests. Try again shortly.";
  }
  if (/ECONNREFUSED|ENOTFOUND|fetch failed|network|timed out|socket/i.test(message)) {
    if (provider === "ollama")
      return "Could not reach Ollama. Start it with `ollama serve` and check the URL in Settings.";
    return "Could not reach the AI provider. Check your connection and try again.";
  }
  return message || "The model could not answer that.";
}

async function fetchJson(url, init, timeoutMs = 60_000) {
  const response = await fetch(url, { ...init, redirect: "error", signal: init?.signal ?? AbortSignal.timeout(timeoutMs) });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!response.ok) {
    const detail = body?.error?.message || body?.error || body?.message || text.slice(0, 300);
    throw new Error(`${response.status} ${detail || response.statusText}`);
  }
  return body;
}

async function ollamaTags(url) {
  const body = await fetchJson(`${url}/api/tags`, { method: "GET" }, 2_500);
  return (body?.models ?? []).map((model) => String(model.name ?? "")).filter(Boolean);
}

function sseLines(response, onDelta) {
  if (!response.body) throw new Error("The provider returned an empty stream.");
  const decoder = new TextDecoder();
  let buffer = "";
  const reader = response.body.getReader();
  return (async () => {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      if (buffer.length > 256_000) {
        await reader.cancel("Provider stream line exceeded the safety limit.");
        throw new Error("The AI provider returned an oversized stream event.");
      }
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed) onDelta(trimmed);
      }
    }
    if (buffer.trim()) onDelta(buffer.trim());
  })();
}

async function streamOllama(input, model, onDelta, signal) {
  const url = normalizeOllamaUrl(publicSettings().ollamaUrl || DEFAULT_OLLAMA_URL);
  const response = await fetch(`${url}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    redirect: "error",
    body: JSON.stringify({
      model,
      stream: true,
      messages: [{ role: "system", content: buildSystemPrompt(input) }, ...input.messages],
      options: { temperature: input.temperature ?? 0.6, num_predict: 1024 },
    }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`${response.status} ${text.slice(0, 300)}`);
  }
  await sseLines(response, (line) => {
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      return;
    }
    const delta = event?.message?.content;
    if (delta) onDelta(delta);
    if (event?.error) throw new Error(String(event.error));
  });
}

async function streamOpenAICompatible({ baseUrl, apiKey, model, extraHeaders = {}, input, onDelta, signal, title }) {
  const body = {
    model,
    stream: true,
    temperature: input.temperature ?? 0.6,
    messages: [{ role: "system", content: buildSystemPrompt(input) }, ...input.messages],
  };
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(title ? { "X-Title": title } : {}),
      ...extraHeaders,
    },
    signal,
    redirect: "error",
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    let detail = text.slice(0, 300);
    try {
      detail = JSON.parse(text)?.error?.message ?? detail;
    } catch {
      /* keep raw text */
    }
    throw new Error(`${response.status} ${detail}`);
  }
  await sseLines(response, (line) => {
    if (!line.startsWith("data:")) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    let event;
    try {
      event = JSON.parse(payload);
    } catch {
      return;
    }
    const delta = event?.choices?.[0]?.delta?.content;
    if (delta) onDelta(delta);
  });
}

export async function models() {
  const url = normalizeOllamaUrl(publicSettings().ollamaUrl || DEFAULT_OLLAMA_URL);
  let installed = [];
  let available = false;
  try {
    installed = await ollamaTags(url);
    available = true;
  } catch {
    installed = [];
  }
  const installedSet = new Set(installed.map((name) => name.toLowerCase()));
  const catalog = CATALOG.filter(
    (model) => model.provider !== "ollama" || installedSet.has(model.id.toLowerCase()),
  ).map((model) => ({ ...model }));
  for (const name of installed) {
    if (!catalog.some((model) => model.id.toLowerCase() === name.toLowerCase())) {
      catalog.push({ id: name, name, provider: "ollama", free: true, note: "Installed locally" });
    }
  }
  return { providers: PROVIDERS, models: catalog, ollama: { available, models: installed } };
}

const activeRequests = new Map();

export function abort(requestId) {
  const controller = activeRequests.get(String(requestId));
  if (controller) {
    controller.abort();
    activeRequests.delete(String(requestId));
    return true;
  }
  return false;
}

export async function chat(payload, onDelta) {
  const input = chatSchema.parse(payload);
  const settings = publicSettings();
  const provider = input.provider ?? settings.provider ?? "ollama";
  let model = String(input.model ?? "").trim();

  if (!model) {
    if (provider === "ollama") {
      const installed = await ollamaTags(settings.ollamaUrl || DEFAULT_OLLAMA_URL).catch(() => []);
      model = installed[0] ?? "qwen2.5-coder:1.5b";
    } else if (provider === "openrouter") model = "qwen/qwen3-coder:free";
    else model = "openai/gpt-5.3";
  }

  if (activeRequests.has(input.requestId)) throw new Error("A request with this identifier is already running.");
  if (activeRequests.size >= 4) throw new Error("Ordinal is already handling four AI requests. Wait for one to finish.");
  const controller = new AbortController();
  activeRequests.set(input.requestId, controller);

  let text = "";
  const emit = (delta) => {
    if (typeof delta !== "string" || !delta) return;
    if (text.length + delta.length > 1_000_000) {
      controller.abort();
      throw new Error("The AI response exceeded Ordinal's 1 MB safety limit.");
    }
    text += delta;
    onDelta?.(delta);
  };

  try {
    if (provider === "openrouter") {
      const apiKey = getProviderKey("openrouter");
      if (!apiKey) throw new Error("Add your OpenRouter key in Settings to use hosted free models.");
      await streamOpenAICompatible({
        baseUrl: OPENROUTER_URL,
        apiKey,
        model,
        title: "Ordinal Browser",
        input,
        onDelta: emit,
        signal: controller.signal,
      });
    } else if (provider === "gateway") {
      const apiKey = getProviderKey("gateway");
      if (!apiKey) throw new Error("Add your AI Gateway key in Settings to use premium models.");
      await streamOpenAICompatible({
        baseUrl: GATEWAY_URL,
        apiKey,
        model,
        input,
        onDelta: emit,
        signal: controller.signal,
      });
    } else {
      await streamOllama(input, model, emit, controller.signal);
    }
    return { ok: true, text, model, provider };
  } catch (error) {
    if (error?.name === "AbortError") return { ok: false, aborted: true, text, model, provider };
    throw new Error(describeError(error, provider));
  } finally {
    activeRequests.delete(input.requestId);
  }
}

export async function test(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Invalid provider test request.");
  const provider = payload.provider ?? publicSettings().provider;
  if (!["ollama", "openrouter", "gateway"].includes(provider)) throw new Error("Unknown AI provider.");
  const key = String(payload.key ?? "").trim();
  const model = String(payload.model ?? "").trim();
  if (key.length > 512 || model.length > 120) throw new Error("Provider test input exceeds the allowed size.");
  const url = normalizeOllamaUrl(String(payload.url ?? "").trim() || publicSettings().ollamaUrl);

  try {
    if (provider === "gateway") {
      const apiKey = key || getProviderKey("gateway");
      if (!apiKey) throw new Error("Enter an AI Gateway key first.");
      await fetchJson(`${GATEWAY_URL}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: model || "openai/gpt-5.3",
          messages: [{ role: "user", content: "Reply with the single word: OK" }],
          max_tokens: 8,
        }),
      }, 20_000);
      return { ok: true, model: model || "openai/gpt-5.3" };
    }
    if (provider === "openrouter") {
      const apiKey = key || getProviderKey("openrouter");
      if (!apiKey) throw new Error("Enter an OpenRouter key first.");
      const chosen = model || "qwen/qwen3-coder:free";
      await fetchJson(`${OPENROUTER_URL}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "X-Title": "Ordinal Browser" },
        body: JSON.stringify({
          model: chosen,
          messages: [{ role: "user", content: "Reply with the single word: OK" }],
          max_tokens: 8,
        }),
      }, 30_000);
      return { ok: true, model: chosen };
    }
    if (provider === "ollama") {
      const installed = await ollamaTags(url);
      const chosen = model || installed[0] || "qwen2.5-coder:7b";
      if (installed.length && !installed.includes(chosen))
        throw new Error(`Ollama is running, but ${chosen} is not installed. Run \`ollama pull ${chosen}\`.`);
      return { ok: true, model: chosen, models: installed };
    }
    throw new Error("Unknown AI provider.");
  } catch (error) {
    throw new Error(describeError(error, provider));
  }
}
