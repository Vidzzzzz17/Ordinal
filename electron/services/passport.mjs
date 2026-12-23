import { app } from "electron";
import path from "node:path";
import { z } from "zod";
import { readEncryptedJson, writeEncryptedJson } from "./secure-json.mjs";

const passportFile = () => path.join(app.getPath("userData"), "passport.json");

const PassportCustomizationSchema = z.object({
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#79648C"),
  surface: z.enum(["ivory", "paper", "midnight"]).default("ivory"),
  header: z.enum(["lavender", "solid", "minimal"]).default("lavender"),
  typography: z.enum(["modern", "editorial"]).default("modern"),
  cornerStyle: z.enum(["rounded", "soft", "classic"]).default("rounded"),
}).strict();

const AvatarSchema = z.string()
  .max(1_500_000)
  .refine((value) => /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(value), {
    message: "Avatar must be a PNG, JPEG, or WebP data image.",
  });

const PassportSchema = z.object({
  version: z.literal(1),
  displayName: z.string().trim().max(80).default(""),
  username: z.string().trim().regex(/^[a-zA-Z0-9_.-]{0,30}$/).default(""),
  bio: z.string().trim().max(240).default(""),
  locale: z.string().trim().max(35).default(""),
  avatarDataUrl: AvatarSchema.nullable().default(null),
  profileVisibility: z.boolean().default(false),
  customization: PassportCustomizationSchema.default({}),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
}).strict();

const PassportPatchSchema = z.object({
  displayName: z.string().trim().max(80).optional(),
  username: z.string().trim().regex(/^[a-zA-Z0-9_.-]{0,30}$/).optional(),
  bio: z.string().trim().max(240).optional(),
  locale: z.string().trim().max(35).optional(),
  avatarDataUrl: AvatarSchema.nullable().optional(),
  profileVisibility: z.boolean().optional(),
  customization: PassportCustomizationSchema.partial().optional(),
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
    username: "",
    bio: "",
    locale: "",
    avatarDataUrl: null,
    profileVisibility: false,
    customization: PassportCustomizationSchema.parse({}),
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
  return structuredClone(readPassport());
}

export function updatePassport(input) {
  const patch = PassportPatchSchema.parse(input);
  const current = readPassport();
  const next = PassportSchema.parse({
    ...current,
    ...patch,
    customization: patch.customization
      ? { ...current.customization, ...patch.customization }
      : current.customization,
    updatedAt: Date.now(),
  });
  writeEncryptedJson(passportFile(), next);
  cache = next;
  return structuredClone(next);
}

export function exportPassport() {
  return JSON.stringify(readPassport(), null, 2);
}

export function deletePassport() {
  const now = Date.now();
  const empty = PassportSchema.parse({
    version: 1,
    displayName: "",
    username: "",
    bio: "",
    locale: "",
    avatarDataUrl: null,
    profileVisibility: false,
    customization: {},
    createdAt: now,
    updatedAt: now,
  });
  writeEncryptedJson(passportFile(), empty);
  cache = empty;
  return true;
}
