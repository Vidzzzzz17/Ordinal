import type { Skill } from "../types";

export const BUILTIN_SKILLS: Skill[] = [
  {
    id: "summarize",
    name: "Summarize this page",
    instruction: "Summarize the attached page: a two-sentence overview, then 3–5 tight key points.",
    needs: "page",
    builtin: true,
  },
  {
    id: "explain",
    name: "Explain it simply",
    instruction:
      "Explain the attached page in plain, everyday language for a curious beginner. Use a short analogy if it helps.",
    needs: "page",
    builtin: true,
  },
  {
    id: "keypoints",
    name: "Key takeaways",
    instruction: "List the single most important takeaways from the attached page as scannable bullets. No preamble.",
    needs: "page",
    builtin: true,
  },
  {
    id: "answer",
    name: "Find the answer",
    instruction:
      "Answer the user's question using only the attached page and selection. If the answer isn't there, say so plainly.",
    needs: "page",
    builtin: true,
  },
  {
    id: "compare",
    name: "Compare my tabs",
    instruction:
      "Compare the attached tabs: shared themes, meaningful differences, and which one is worth reading first.",
    needs: "tabs2",
    builtin: true,
  },
  {
    id: "table",
    name: "Extract the data",
    instruction:
      "Find tables, prices or structured data in the attached page and present it as a clean markdown table with a one-line note.",
    needs: "page",
    builtin: true,
  },
  {
    id: "memory",
    name: "Save to memory",
    instruction:
      "Write one short sentence (max 30 words) capturing what is worth remembering about the attached page. Return only that sentence, no quotes.",
    needs: "page",
    builtin: true,
  },
];

export function allSkills(custom: { id: string; name: string; instruction: string }[]): Skill[] {
  return [...BUILTIN_SKILLS, ...custom.map((skill) => ({ ...skill, builtin: false, needs: "page" as const }))];
}

export function skillById(custom: { id: string; name: string; instruction: string }[], id: string): Skill | undefined {
  return allSkills(custom).find((skill) => skill.id === id);
}
