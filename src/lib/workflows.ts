export interface WorkflowStep {
  url: string;
  title: string;
}

/** Keep workflows deliberately limited to ordinary web navigation. */
export function normalizeWorkflowSteps(input: unknown): WorkflowStep[] {
  if (!Array.isArray(input)) return [];
  const output: WorkflowStep[] = [];
  const seen = new Set<string>();
  for (const value of input.slice(0, 20)) {
    if (!value || typeof value !== "object") continue;
    const item = value as { url?: unknown; title?: unknown };
    if (typeof item.url !== "string" || item.url.length > 2048) continue;
    try {
      const url = new URL(item.url);
      if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) continue;
      const normalized = url.toString();
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      output.push({ url: normalized, title: typeof item.title === "string" ? item.title.slice(0, 200) : url.hostname });
    } catch {
      // Ignore malformed and non-web destinations rather than executing them.
    }
  }
  return output;
}
