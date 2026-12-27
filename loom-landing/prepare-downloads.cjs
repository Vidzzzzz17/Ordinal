const fs = require("node:fs");
const path = require("node:path");
const manifest = require("./release-manifest.json");
const output = path.join(__dirname, "dist/downloads");
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log("Wrote installer manifest for Windows, macOS, and Android.");
