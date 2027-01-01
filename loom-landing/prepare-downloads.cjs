const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const manifest = require("./release-manifest.json");
const base = process.env.ORDINAL_DOWNLOAD_BASE?.replace(/\/?$/, "/");
const output = path.join(__dirname, "dist/downloads");

async function prepare() {
  fs.mkdirSync(output, { recursive: true });
  for (const [platform, file] of Object.entries(manifest)) {
    const hash = crypto.createHash("sha256");
    let size = 0;
    for (const part of file.parts) {
      if (!/^(windows|android)-\d{2}\.bin$/.test(part))
        throw new Error("Invalid release filename");
      const target = path.join(output, part);
      let bytes;
      if (fs.existsSync(target)) bytes = fs.readFileSync(target);
      else {
        if (!base || new URL(base).protocol !== "https:")
          throw new Error(
            "Package Ordinal locally or set ORDINAL_DOWNLOAD_BASE to the HTTPS release directory.",
          );
        const response = await fetch(base + part, {
          redirect: "error",
          signal: AbortSignal.timeout(120000),
        });
        if (!response.ok)
          throw new Error(`Release asset ${part} returned ${response.status}`);
        bytes = Buffer.from(await response.arrayBuffer());
      }
      if (bytes.length > 8 * 1024 * 1024)
        throw new Error("Release part exceeds the expected size");
      hash.update(bytes);
      size += bytes.length;
      fs.writeFileSync(target, bytes);
    }
    if (size !== file.size || hash.digest("hex") !== file.sha256)
      throw new Error(`${platform} release integrity check failed`);
    console.log(`Verified ${platform} release: ${size} bytes`);
  }
  fs.writeFileSync(
    path.join(output, "manifest.json"),
    JSON.stringify(manifest, null, 2),
  );
}
prepare().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
