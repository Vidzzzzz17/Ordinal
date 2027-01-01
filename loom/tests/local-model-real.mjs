import assert from "node:assert/strict";
import { EmbeddedEngine } from "../desktop/embedded-engine.mjs";
const engine = new EmbeddedEngine(process.env.LOCALAPPDATA);
try {
  assert.equal((await engine.status()).supported,true);
  await engine.install();
  assert.equal((await engine.status()).downloaded,true);
  const output = await engine.chat("Answer the user precisely.", "What is 2 + 2? Reply with just the number.", {maxTokens:32});
  assert.match(output,/\b4\b/);
  console.log("Actual pinned Qwen llama.cpp CPU reply: "+output);
} finally {engine.stop();}
