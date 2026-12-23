import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const artifacts = path.join(here, "..", "artifacts");
const userData = path.join(artifacts, ".smoke-user-data");
mkdirSync(artifacts, { recursive: true });
mkdirSync(userData, { recursive: true });

const { default: electronPath } = await import("electron");
const child = spawn(String(electronPath), process.platform === "linux" ? ["--password-store=gnome-libsecret", "."] : ["."], {
  stdio: "inherit",
  env: {
    ...process.env,
    LOOM_SMOKE: "1",
    LOOM_USER_DATA: userData,
  },
});

child.once("error", (error) => {
  console.error("Unable to start Electron smoke test:", error);
  process.exitCode = 1;
});
child.once("exit", (code, signal) => {
  process.exitCode = Number.isInteger(code) ? code : 1;
  if (signal) console.error(`Electron smoke test terminated by ${signal}.`);
});