const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const fs = require("node:fs/promises");
test("Windows cached runtime is opt-in and shared; no shared delete", async () => {
  const { EmbeddedEngine, ASSETS, buildLaunchArgs, isDownloadHost } = await import("../desktop/embedded-engine.mjs");
  const base = await fs.mkdtemp(path.join(os.tmpdir(),"ordinal-test-"));
  try {
    let calls=0;
    const engine = new EmbeddedEngine(base,{platform:"win32",arch:"x64",fetchImpl:async()=>{calls++;throw Error("unwanted fetch")}});
    assert.equal(engine.root,path.join(base,"Substrate","LocalModel","qwen-coder-v1"));
    assert.equal((await engine.status()).downloaded,false);
    await assert.rejects(engine.start(), /Download/);
    assert.equal(calls,0);
    assert.equal(typeof engine.remove,"undefined");
    assert.equal(ASSETS.length,2);
    assert.equal(isDownloadHost("https://evil.test"),false);
    assert.ok(buildLaunchArgs("model",1234,"key",2).includes("127.0.0.1"));
  } finally { await fs.rm(base,{recursive:true,force:true}); }
});
