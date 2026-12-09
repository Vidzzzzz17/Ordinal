import type { ActionKind } from "../types";
import { hostOf } from "./util";

export interface ActionDraft {
  type: ActionKind;
  url?: string;
  label: string;
}

const FENCE = /```loom-action[^\n]*\n?([\s\S]*?)```/gi;

function parseAction(raw: string): ActionDraft | null {
  let data: unknown;
  try {
    data = JSON.parse(raw.trim());
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  const type = record.type === "open" || record.type === "read" ? record.type : null;
  if (!type) return null;
  if (type === "read") return { type, label: "Read the current page" };
  const url = typeof record.url === "string" ? record.url.trim() : "";
  if (!/^https?:\/\/[^\s]+$/i.test(url)) return null;
  return { type, url, label: `Open ${hostOf(url)}` };
}

export function extractAction(text: string): { text: string; action: ActionDraft | null } {
  let action: ActionDraft | null = null;
  const stripped = text.replace(FENCE, (match, body: string) => {
    if (action) return "";
    const parsed = parseAction(body);
    if (!parsed) return match;
    action = parsed;
    return "";
  });
  const clean = stripped
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text: clean, action };
}

export function stripActionFence(text: string): string {
  let out = "";
  let rest = text;
  for (;;) {
    const open = rest.indexOf("```loom-action");
    if (open < 0) {
      out += rest;
      break;
    }
    out += rest.slice(0, open);
    const lineEnd = rest.indexOf("\n", open);
    const close = lineEnd < 0 ? -1 : rest.indexOf("```", lineEnd + 1);
    if (close < 0) break;
    rest = rest.slice(close + 3);
  }
  return out.trimEnd();
}
