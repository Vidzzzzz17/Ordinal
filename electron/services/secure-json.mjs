import { safeStorage } from "electron";
import fs from "node:fs";
import path from "node:path";

const FORMAT = "loom-encrypted-json-v1";

export function secureStorageStatus() {
  const backend = process.platform === "linux"
    ? (typeof safeStorage.getSelectedStorageBackend === "function" ? safeStorage.getSelectedStorageBackend() : "unknown")
    : process.platform === "darwin" ? "macOS Keychain"
    : process.platform === "win32" ? "Windows DPAPI"
    : "unknown";
  return { backend, protected: backend !== "basic_text" && backend !== "unknown" };
}

export function readEncryptedJson(filePath, fallback) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return fallback;
    throw error;
  }

  const stored = JSON.parse(raw);
  if (stored?.format !== FORMAT) {
    // One-way migration: encrypt existing plaintext profiles immediately
    // after reading them, without exposing their contents to the renderer.
    writeEncryptedJson(filePath, stored);
    return stored;
  }
  const plaintext = safeStorage.decryptString(Buffer.from(stored.payload, "base64"));
  return JSON.parse(plaintext);
}

export function writeEncryptedJson(filePath, value) {
  const payload = safeStorage.encryptString(JSON.stringify(value)).toString("base64");
  const contents = JSON.stringify({ format: FORMAT, payload });
  const directory = path.dirname(filePath);
  const temporary = `${filePath}.tmp-${process.pid}`;
  fs.mkdirSync(directory, { recursive: true });
  try {
    fs.writeFileSync(temporary, contents, { encoding: "utf8", mode: 0o600, flag: "wx" });
    fs.renameSync(temporary, filePath);
  } finally {
    try { fs.rmSync(temporary, { force: true }); } catch { /* best-effort temp cleanup */ }
  }
}
