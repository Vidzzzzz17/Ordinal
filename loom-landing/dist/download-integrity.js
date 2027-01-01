/* The release manifest is public data, not executable instructions.
 * Reject schema changes, unexpected names, and oversized or mixed chunks.
 * The digest provides consistency, not a publisher signature. */
const DOWNLOAD_CHUNK_SIZE = 8 * 1024 * 1024;
const DOWNLOAD_MAX_SIZE = 200 * 1024 * 1024;
function validateReleaseFile(manifest, platform, base) {
  const release = base === "/workspace-preview/files/" ? "Ordinal-Workspace-Preview-" :
    base === "/downloads/" ? "Ordinal-" : "";
  if (platform !== "windows" && platform !== "android")
    throw Error("Unknown download platform.");
  const type = { windows: ["Windows", "exe"], android: ["Android", "apk"] }[platform];
  if (!release || !type || !Object.hasOwn(manifest || {}, platform))
    throw Error("Download information is unavailable. Please try again.");
  const file = manifest[platform];
  const version = base === "/workspace-preview/files/" ? "0.6.1" : "0.6.0";
  const expectedName = release + type[0] + "-" + version + "." + type[1];
  if (!file || typeof file.name !== "string" || file.name !== expectedName ||
      !Number.isSafeInteger(file.size) || file.size < 1024 || file.size > DOWNLOAD_MAX_SIZE ||
      typeof file.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(file.sha256) ||
      !Array.isArray(file.parts) || file.parts.length !== Math.ceil(file.size / DOWNLOAD_CHUNK_SIZE) ||
      file.parts.some((part, i) => part !== platform + "-" + String(i).padStart(2, "0") + ".bin"))
    throw Error("Download information is invalid. Please retry later.");
  return file;
}
async function readExactPart(response, expected, signal) {
  if (!response.ok || !response.body)
    throw Error("A download was interrupted. Please try again.");
  const reader = response.body.getReader();
  const out = new Uint8Array(expected);
  let loaded = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const {value, done} = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      if (loaded + value.byteLength > expected)
        throw Error("A release file has an unexpected size. Please retry.");
      out.set(value, loaded);
      loaded += value.byteLength;
    }
    if (loaded !== expected)
      throw Error("The download was incomplete. Please retry.");
    return out;
  } finally {
    // Cancel the response stream on malformed data as well as user cancellation.
    try { await reader.cancel(); } catch {}
    reader.releaseLock();
  }
}
async function assembleDownload({base, platform, signal, fetcher = fetch, digest = crypto.subtle.digest.bind(crypto.subtle), onProgress = () => {}, onVerify = () => {}}) {
  signal.throwIfAborted();
  const options = { signal, cache: "no-store", redirect: "error" };
  const response = await fetcher(base + "manifest.json", options);
  if (!response.ok)
    throw Error("Download information is unavailable. Please try again.");
  const file = validateReleaseFile(await response.json(), platform, base);
  const parts = [];
  let loaded = 0;
  for (const [index, part] of file.parts.entries()) {
    signal.throwIfAborted();
    const data = await readExactPart(await fetcher(base + part, options),
      Math.min(DOWNLOAD_CHUNK_SIZE, file.size - index * DOWNLOAD_CHUNK_SIZE), signal);
    const magic = platform === "windows" ? [77, 90] : [80, 75];
    if (index === 0 && (data[0] !== magic[0] || data[1] !== magic[1]))
      throw Error("The release file has an unexpected format. Please retry.");
    parts.push(data);
    loaded += data.byteLength;
    onProgress(loaded, file.size);
  }
  const blob = new Blob(parts, {type: "application/octet-stream"});
  onVerify();
  signal.throwIfAborted();
  const buffer = await blob.arrayBuffer();
  signal.throwIfAborted();
  const hash = Array.from(new Uint8Array(await digest("SHA-256", buffer)))
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  // WebCrypto cannot be interrupted while hashing; never save after Cancel.
  signal.throwIfAborted();
  if (hash !== file.sha256)
    throw Error("The download could not be verified. Please retry.");
  return {file, blob};
}

export {validateReleaseFile, readExactPart, assembleDownload};
