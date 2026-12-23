import { app } from "electron";
import path from "node:path";
import { z } from "zod";
import { readEncryptedJson, writeEncryptedJson } from "./secure-json.mjs";

const passportFile = () => path.join(app.getPath("userData"), "passport.json");

const PassportSchema = z.object({
  version: z.literal(1),
  displayName: z.string().trim().max(80).default(""),
  bio: z.string().trim().max(240).default(""),
  locale: z.string().trim().max(35).default(""),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
}).strict();

const PassportPatchSchema = z.object({
  displayName: z.string().trim().max(80).optional(),
  bio: z.string().trim().max(240).optional(),
  locale: z.string().trim().max(35).optional(),
}).strict().refine((patch) => Object.keys(patch).length > 0, {
  message: "Provide at least one Passport field to update.",
});

let cache;

function readPassport() {
  if (cache) return cache;
  const now = Date.now();
  const stored = readEncryptedJson(passportFile(), {
    version: 1,
    displayName: "",
    bio: "",
    locale: "",
    createdAt: now,
    updatedAt: now,
  });
  const parsed = PassportSchema.safeParse(stored);
  if (!parsed.success) {
    throw new Error("Ordinal Passport data is invalid. It was not overwritten.");
  }
  cache = parsed.data;
  return cache;
}

export function getPassport() {
  return { ...readPassport() };
}

export function updatePassport(input) {
  const patch = PassportPatchSchema.parse(input);
  const current = readPassport();
  const next = PassportSchema.parse({
    ...current,
    ...patch,
    updatedAt: Date.now(),
  });
  writeEncryptedJson(passportFile(), next);
  cache = next;
  return { ...next };
}

export function exportPassport() {
  return JSON.stringify(readPassport(), null, 2);
}

export function deletePassport() {
  const now = Date.now();
  const empty = PassportSchema.parse({
    version: 1,
    displayName: "",
    bio: "",
    locale: "",
    createdAt: now,
    updatedAt: now,
  });
  writeEncryptedJson(passportFile(), empty);
  cache = empty;
  return true;
}
