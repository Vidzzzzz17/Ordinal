export type InputIntent =
  | { kind: "url"; url: string }
  | { kind: "search"; query: string }
  | { kind: "ask"; query: string }
  | { kind: "empty" };

const QUESTION_START =
  /^(how|what|why|when|where|who|whom|which|whose|can|could|should|would|is|are|was|were|do|does|did|explain|summari[sz]e|compare|define|describe|find|tell me|show me|help me|translate|make|write|draft)\b/i;

const HOST =
  /^(localhost(:\d+)?|(\d{1,3}\.){3}\d{1,3}(:\d+)?|[^\s/?#]+\.[a-z]{2,})(:\d+)?([/?#].*)?$/i;

function looksLikeHost(value: string): boolean {
  return !/\s/.test(value) && HOST.test(value);
}

export function classifyInput(raw: string): InputIntent {
  const value = raw.trim();
  if (!value) return { kind: "empty" };
  if (/^https?:\/\/\S+$/i.test(value)) return { kind: "url", url: value };
  if (looksLikeHost(value)) return { kind: "url", url: `https://${value}` };
  if (value.includes(" ") && looksLikeHost(value.split(" ")[0])) return { kind: "search", query: value };
  if (value.endsWith("?") || QUESTION_START.test(value)) return { kind: "ask", query: value };
  return { kind: "search", query: value };
}

export function searchUrl(engine: string, query: string): string {
  const q = encodeURIComponent(query);
  if (engine === "google") return `https://www.google.com/search?q=${q}`;
  if (engine === "brave") return `https://search.brave.com/search?q=${q}`;
  if (engine === "bing") return `https://www.bing.com/search?q=${q}`;
  return `https://duckduckgo.com/?q=${q}`;
}

export function hostOf(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function displayUrl(url: string): string {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    return `${parsed.hostname.replace(/^www\./, "")}${parsed.pathname === "/" ? "" : parsed.pathname}${
      parsed.search ? parsed.search : ""
    }`;
  } catch {
    return url;
  }
}

export function isSecure(url: string): boolean {
  return /^https:/i.test(url);
}

export function isWebUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function greeting(): { eyebrow: string; line: string } {
  const now = new Date();
  const hour = now.getHours();
  const eyebrow = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  if (hour < 5) return { eyebrow, line: "Late-night rabbit holes, welcome." };
  if (hour < 12) return { eyebrow, line: "Good morning, curious mind." };
  if (hour < 18) return { eyebrow, line: "A quiet afternoon, a new thread." };
  return { eyebrow, line: "A little space for big ideas." };
}

export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`~|-]/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
