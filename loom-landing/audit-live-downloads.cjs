// Read-only audit of the two public download channels. No deploy, upload or credentials.
const assert = require("node:assert/strict");
const host = "https://loom-browser.vercel.app";
(async () => {
  const {assembleDownload} = await import("./dist/download-integrity.js");
  const known = require("./release-manifest.json");
  for (const [page,base,version] of [["/download/","/downloads/","0.6.0"],["/workspace-preview/","/workspace-preview/files/","0.6.1"]]) {
    const response = await fetch(host + page, {redirect:"error",signal:AbortSignal.timeout(30000)});
    assert.equal(response.status,200, "Public page " + page);
    const html = await response.text();
    assert.ok(html.includes(version), "Missing channel version on " + page);
    for (const platform of ["windows","android"]) {
      const result = await assembleDownload({base,platform,signal:AbortSignal.timeout(180000),fetcher:(url,options)=>fetch(host+url,options)});
      if (base === "/downloads/") assert.deepEqual(result.file,known[platform], "Stable manifest must match repository record");
      assert.equal(result.blob.size,result.file.size);
      console.log("Verified publicly served " + result.file.name + " · " + result.file.size + " bytes · sha256 " + result.file.sha256);
    }
  }
})().catch(error=>{console.error(error);process.exitCode=1});
