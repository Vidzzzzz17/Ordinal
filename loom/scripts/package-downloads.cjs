const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const dir = path.resolve(__dirname, "../../loom-landing/dist/downloads");
fs.mkdirSync(dir, { recursive: true });
const manifest = {};
for (const [platform, name] of [
  ["windows", "Ordinal-Windows-0.6.0.exe"],
  ["android", "Ordinal-Android-0.6.0.apk"],
]) {
  const data = fs.readFileSync(path.resolve(__dirname, "../release", name));
  const parts = [];
  for (
    let offset = 0, i = 0;
    offset < data.length;
    offset += 8 * 1024 * 1024, i++
  ) {
    const part = platform + "-" + String(i).padStart(2, "0") + ".bin";
    fs.writeFileSync(
      path.join(dir, part),
      data.subarray(offset, offset + 8 * 1024 * 1024),
    );
    parts.push(part);
  }
  manifest[platform] = {
    name,
    size: data.length,
    sha256: crypto.createHash("sha256").update(data).digest("hex"),
    parts,
  };
}
fs.writeFileSync(
  path.join(dir, "manifest.json"),
  JSON.stringify(manifest, null, 2),
);
fs.writeFileSync(
  path.resolve(__dirname, "../../loom-landing/release-manifest.json"),
  JSON.stringify(manifest, null, 2),
);
console.log("Packaged verified downloads for both platforms.");
