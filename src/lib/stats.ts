import type { HistoryEntry } from "../types";
import { hostOf } from "./util";

export const HEAT_WEEKS = 12;

export interface HeatCell {
  key: string;
  date: Date;
  count: number;
  level: number;
}

export function buildHeat(history: { ts: number }[]): HeatCell[][] {
  const counts = new Map<string, number>();
  for (const entry of history) {
    const day = new Date(entry.ts);
    day.setHours(0, 0, 0, 0);
    const key = day.toDateString();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const weekStart = new Date(today);
  weekStart.setDate(weekStart.getDate() - weekStart.getDay());
  const weeks: HeatCell[][] = [];
  for (let w = HEAT_WEEKS - 1; w >= 0; w -= 1) {
    const column: HeatCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const date = new Date(weekStart);
      date.setDate(date.getDate() - w * 7 + d);
      if (date > today) {
        column.push({ key: `pad-${w}-${d}`, date, count: 0, level: -1 });
        continue;
      }
      const count = counts.get(date.toDateString()) ?? 0;
      const level = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
      column.push({ key: date.toISOString(), date, count, level });
    }
    weeks.push(column);
  }
  return weeks;
}

export function topHosts(history: { url: string }[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const entry of history) {
    const host = hostOf(entry.url);
    if (!host || !/^https?:/i.test(entry.url)) continue;
    counts.set(host, (counts.get(host) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
}

export function weekCount(history: HistoryEntry[]): number {
  const cutoff = Date.now() - 7 * 86_400_000;
  return history.filter((entry) => entry.ts >= cutoff).length;
}
