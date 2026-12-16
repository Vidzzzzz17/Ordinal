"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { catalog, sources, maxListBytes, maxSnapshotBytes } = require("../shared/brave-list-sources.cjs");

async function download(source) {
  const response = await fetch(source.url, {redirect: "error", signal: AbortSignal.timeout(25000)});
  if (!response.ok || !response.body)
    throw new Error(source.name + " returned HTTP " + response.status);
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > maxListBytes) throw new Error("Oversized list: " + source.name);
    chunks.push(chunk);
  }
  const buffer = Buffer.concat(chunks, bytes);
  const text = new TextDecoder("utf-8", {fatal: true}).decode(buffer);
  if (!text.trim() || /^\s*<(?:!doctype|html)/i.test(text))
    throw new Error("Not a plain-text filter list: " + source.name);
  return { ...source, bytes, buffer, sha256: createHash("sha256").update(buffer).digest("hex") };
}

async function main() {
  const target = process.argv[2];
  if (!target || !path.isAbsolute(target))
    throw new Error("Supply an absolute path for a new snapshot directory.");
  // Never overwrite an existing snapshot. Manifest is written last, only after
  // all fixed-allowlist downloads succeed; nothing requests a site being browsed.
  await fs.mkdir(target);
  try {
    const files = [];
    for (let i = 0; i < sources.length; i += 6)
      files.push(...await Promise.all(sources.slice(i, i + 6).map(download)));
    if (files.reduce((size, file) => size + file.bytes, 0) > maxSnapshotBytes)
      throw new Error("Oversized snapshot.");
    for (const file of files) await fs.writeFile(path.join(target, file.name), file.buffer, {flag: "wx"});
    const manifest = { schema: 1, catalog, downloadedAt: new Date().toISOString(),
      files: files.map(({buffer, ...rest}) => rest) };
    await fs.writeFile(path.join(target, "brave-snapshot.json"), JSON.stringify(manifest, null, 2) + "\n", {flag: "wx"});
    console.log("Prepared " + files.length + " local Brave-catalog filter sources.");
  } catch (error) {
    // Keep an incomplete directory for diagnosis; without the manifest
    // the catalog snapshot is never treated as complete.
    console.error("Snapshot was not completed; use a different new directory.");
    throw error;
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
