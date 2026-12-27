const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync, spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const site = __dirname;
const dist = path.join(site, "dist");
const newFiles = path.join(dist, "workspace-preview/files");
const oldFiles = require("./release-manifest.json");
const exactNames = {
  windows: "Ordinal-Workspace-Preview-Windows-0.6.1.exe",
  android: "Ordinal-Workspace-Preview-Android-0.6.1.apk",
};
const limit = 8 * 1024 * 1024;
const child = (script, env) =>
  execFileSync(process.execPath, [path.join(site, script)], { stdio: "inherit", env });

function packageParts(source) {
  const parts = {};
  fs.mkdirSync(newFiles, { recursive: true });
  for (const [platform, name] of Object.entries(exactNames)) {
    const file = path.join(source, name);
    const size = fs.statSync(file).size;
    if (size < 1024 || size > 200 * 1024 * 1024) throw new Error("Invalid " + platform + " package size.");
    const hash = crypto.createHash("sha256"), names = [];
    const fd = fs.openSync(file, "r");
    try {
      const data = Buffer.alloc(limit);
      for (let pos = 0; pos < size; ) {
        const n = fs.readSync(fd, data, 0, Math.min(data.length, size - pos), pos);
        if (!n) throw new Error("Unexpected end of package.");
        const bytes = data.subarray(0, n);
        if (pos === 0 && bytes.subarray(0, 2).toString("ascii") !== (platform === "windows" ? "MZ" : "PK"))
          throw new Error("Unexpected " + platform + " package type.");
        const part = platform + "-" + String(names.length).padStart(2, "0") + ".bin";
        hash.update(bytes);
        fs.writeFileSync(path.join(newFiles, part), bytes);
        names.push(part);
        pos += n;
      }
    } finally { fs.closeSync(fd); }
    parts[platform] = { name, size, sha256: hash.digest("hex"), parts: names };
  }
  fs.writeFileSync(path.join(newFiles, "manifest.json"), JSON.stringify(parts, null, 2) + "\n");
  return parts;
}

async function verify(parts) {
  const server = spawn(process.execPath, [path.join(site, "preview.cjs")], { stdio: "inherit" });
  try {
    const base = "http://127.0.0.1:3087";
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try { ready = (await fetch(base + "/", { signal: AbortSignal.timeout(2000) })).ok; } catch {}
      if (ready) break;
      if (server.exitCode !== null) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.equal(ready, true, "Static candidate did not serve pages");
    const response = await fetch(base + "/workspace-preview/");
    assert.equal(response.status, 200);
    const html = await response.text();
    for (const term of ["0.6.1", 'data-release="workspace"', "Debug-signed", "not signed", "does not copy its data"])
      assert.ok(html.includes(term), "Missing release note: " + term);
    assert.match(await (await fetch(base + "/download/")).text(), /\/workspace-preview\//);
    for (const [prefix, expected] of [["/downloads/", oldFiles], ["/workspace-preview/files/", parts]]) {
      const published = await fetch(base + prefix + "manifest.json");
      assert.equal(published.status, 200);
      assert.deepEqual(await published.json(), expected);
      for (const [platform, info] of Object.entries(expected)) {
        const hash = crypto.createHash("sha256");
        let received = 0;
        for (const part of info.parts) {
          const res = await fetch(base + prefix + part);
          assert.equal(res.status, 200);
          const bytes = Buffer.from(await res.arrayBuffer());
          assert.ok(bytes.length <= limit);
          received += bytes.length;
          hash.update(bytes);
        }
        assert.equal(received, info.size);
        assert.equal(hash.digest("hex"), info.sha256);
        console.log("Served and verified " + prefix + platform + ": " + info.name + " (" + received + " bytes), SHA-256 " + info.sha256);
      }
    }
  } finally { server.kill(); }
}

async function bundle(source, output) {
  if (!source || !output) throw new Error("Usage: stage-workspace.cjs <verified-artifact-folder> <empty-stage-folder>");
  if (fs.existsSync(output)) throw new Error("Use a fresh staging directory.");
  const parts = packageParts(source);
  const env = { ...process.env, ORDINAL_WORKSPACE_STAGE: "1" };
  child("generate.cjs", env);
  // Preserve the exact existing 0.6.0 downloads or fail closed if they differ.
  child("prepare-downloads.cjs", env);
  child("check.cjs", env);
  await verify(parts);
  const outputDir = path.resolve(output, ".vercel/output");
  fs.mkdirSync(outputDir, { recursive: true });
  fs.cpSync(dist, path.join(outputDir, "static"), { recursive: true });
  fs.writeFileSync(path.join(outputDir, "config.json"), JSON.stringify({
    version: 3,
    routes: [
      { src: "^/$", dest: "/index.html" },
      { src: "^/(.*)/$", dest: "/$1/index.html", check: true },
      { handle: "filesystem" },
      { src: "^/.*$", dest: "/404.html", status: 404 },
    ],
  }, null, 2) + "\n");
  fs.copyFileSync(path.join(site, "WORKSPACE-RELEASE.md"), path.resolve(output, "WORKSPACE-RELEASE.md"));
}
bundle(process.argv[2], process.argv[3]).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
