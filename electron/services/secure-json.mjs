import { safeStorage } from "electron";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DATA_FORMAT = "loom-encrypted-json-v2";
const KEY_FORMAT = "loom-profile-key-v1";
const LEGACY_FORMAT = "loom-encrypted-json-v1";
const LEGACY_SECRET_FIELDS = ["gatewayKeyEnc", "openrouterKeyEnc"];
let masterKey = null;
let backend = "unknown";

function atomicWrite(filePath, contents) {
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

function requireMasterKey() {
  if (!masterKey || masterKey.length !== 32) {
    throw new Error("Loom's encrypted profile storage has not been initialized.");
  }
}

function writeKeyFile(filePath, encryptedKey) {
  atomicWrite(filePath, JSON.stringify({ format: KEY_FORMAT, payload: encryptedKey.toString("base64") }));
}

export function secureStorageStatus() {
  return { backend, protected: backend !== "basic_text" && backend !== "unknown" };
}

export function encryptString(value) {
  requireMasterKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", masterKey, iv);
  const encrypted = Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]);
  return "aesgcm:v1:" + Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

export function decryptString(value) {
  requireMasterKey();
  if (typeof value !== "string" || !value.startsWith("aesgcm:v1:")) {
    throw new Error("Unsupported encrypted value format.");
  }
  const payload = Buffer.from(value.slice("aesgcm:v1:".length), "base64");
  if (payload.length < 28) throw new Error("Encrypted value is truncated.");
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const ciphertext = payload.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", masterKey, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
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
  if (stored?.format !== DATA_FORMAT) {
    throw new Error("Loom profile migration must complete before profile data can be read.");
  }
  return JSON.parse(decryptString(stored.payload));
}

export function writeEncryptedJson(filePath, value) {
  const payload = encryptString(JSON.stringify(value));
  atomicWrite(filePath, JSON.stringify({ format: DATA_FORMAT, payload }));
}

export async function migrateLegacyJsonFile(filePath) {
  let raw;
  try { raw = fs.readFileSync(filePath, "utf8"); }
  catch (error) { if (error?.code === "ENOENT") return; throw error; }

  const stored = JSON.parse(raw);
  if (stored?.format === DATA_FORMAT) return;

  let data;
  if (stored?.format === LEGACY_FORMAT) {
    const decrypted = await safeStorage.decryptStringAsync(Buffer.from(stored.payload, "base64"));
    data = JSON.parse(decrypted.result);
  } else {
    data = stored;
  }

  if (path.basename(filePath) === "settings.json") {
    for (const field of LEGACY_SECRET_FIELDS) {
      if (typeof data[field] === "string" && data[field] && !data[field].startsWith("aesgcm:v1:")) {
        const decrypted = await safeStorage.decryptStringAsync(Buffer.from(data[field], "base64"));
        data[field] = encryptString(decrypted.result);
      }
    }
  }
  writeEncryptedJson(filePath, data);
}

export async function initializeSecureStorage(userDataPath) {
  if (masterKey) return;
  const available = await safeStorage.isAsyncEncryptionAvailable();
  if (!available) throw new Error("The operating system credential store is unavailable; Loom will not write profile data in plaintext.");

  backend = process.platform === "linux"
    ? (typeof safeStorage.getSelectedStorageBackend === "function" ? safeStorage.getSelectedStorageBackend() : "unknown")
    : process.platform === "darwin" ? "macOS Keychain"
    : process.platform === "win32" ? "Windows DPAPI"
    : "unknown";

  const keyPath = path.join(userDataPath, "loom-profile-key.json");
  try {
    const storedKey = JSON.parse(fs.readFileSync(keyPath, "utf8"));
    if (storedKey?.format !== KEY_FORMAT) throw new Error("Unsupported Loom profile key format.");
    const decrypted = await safeStorage.decryptStringAsync(Buffer.from(storedKey.payload, "base64"));
    masterKey = Buffer.from(decrypted.result, "base64");
    if (masterKey.length !== 32) throw new Error("Loom profile key has an invalid length.");
    if (decrypted.shouldReEncrypt) {
      const rotated = await safeStorage.encryptStringAsync(masterKey.toString("base64"));
      writeKeyFile(keyPath, rotated);
    }
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    for (const name of ["settings.json", "loom-data.json", "passport.json"]) {
      const existingPath = path.join(userDataPath, name);
      if (!fs.existsSync(existingPath)) continue;
      const existing = JSON.parse(fs.readFileSync(existingPath, "utf8"));
      if (existing?.format === DATA_FORMAT) {
        throw new Error("Loom's encrypted profile key is missing. Refusing to overwrite data that cannot be decrypted.");
      }
    }
    masterKey = randomBytes(32);
    const encryptedKey = await safeStorage.encryptStringAsync(masterKey.toString("base64"));
    writeKeyFile(keyPath, encryptedKey);
  }

  for (const name of ["settings.json", "loom-data.json", "passport.json"]) {
    await migrateLegacyJsonFile(path.join(userDataPath, name));
  }
}
