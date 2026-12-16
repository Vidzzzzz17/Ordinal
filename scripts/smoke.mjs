import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const privateCheck = process.env.LOOM_SMOKE_PRIVATE === "1";
const userData = privateCheck ? mkdtempSync(path.join(tmpdir(), "loom-private-smoke-")) :
  path.join(here, "..", "artifacts", ".smoke-user-data");
mkdirSync(path.join(here, "..", "artifacts"), { recursive: true });
mkdirSync(userData, { recursive: true });

const { default: electronPath } = await import("electron");
const app = spawn(String(electronPath), ["."], {
  stdio: "inherit",
  env: {
    ...process.env,
    LOOM_SMOKE: "1",
    LOOM_USER_DATA: userData,
  },
});
app.on("exit", (code) => {
  if (privateCheck) {
    try { rmSync(userData, { recursive: true, force: true, maxRetries: 4 }); } catch {}
  }
  process.exit(code ?? 1);
});
