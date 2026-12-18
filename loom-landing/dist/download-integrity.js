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
// Keep a single stalled CDN request from leaving the download card stuck forever.
const REQUEST_TIMEOUT_MS = 45000;
const MAX_MANIFEST_BYTES = 32 * 1024;
class TransientDownloadError extends Error {}
async function boundedRequest(signal, timeoutMs, work, onRetry) {
  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted();
    const controller = new AbortController();
    const cancel = () => controller.abort(signal.reason);
    signal.addEventListener("abort", cancel, {once:true});
    const timer = setTimeout(() => controller.abort(new DOMException("The download request timed out.", "TimeoutError")), timeoutMs);
    try {
      const result = await work(controller.signal);
      controller.signal.throwIfAborted();
      return result;
    } catch (error) {
      signal.throwIfAborted();
      const timeout = controller.signal.aborted && controller.signal.reason?.name === "TimeoutError";
      const retryable = timeout || error instanceof TransientDownloadError || error instanceof TypeError;
      if (!retryable || attempt === 1) {
        if (timeout) throw Error("The download timed out. Please retry when your connection is stable.");
        throw error;
      }
      onRetry();
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
    }
  }
  throw Error("The download could not be completed.");
}
function checkHttp(response) {
  if ([408, 500, 502, 503, 504].includes(response.status)) {
    void response.body?.cancel().catch(() => undefined);
    throw new TransientDownloadError("The release server temporarily interrupted the download.");
  }
}
async function readManifest(response, signal) {
  checkHttp(response);
  if (!response.ok || !response.body) throw Error("Download information is unavailable. Please try again.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", {fatal:true});
  let text = "", loaded = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const {value, done} = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      loaded += value.byteLength;
      if (loaded > MAX_MANIFEST_BYTES) throw Error("Download information is too large.");
      text += decoder.decode(value, {stream:true});
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    try { await reader.cancel(); } catch {}
    reader.releaseLock();
  }
}
async function readExactPart(response, expected, signal) {
  checkHttp(response);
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
async function assembleDownload({base, platform, signal, fetcher = fetch, digest = crypto.subtle.digest.bind(crypto.subtle), onProgress = () => {}, onVerify = () => {}, onRetry = () => {}, requestTimeoutMs = REQUEST_TIMEOUT_MS}) {
  signal.throwIfAborted();
  if (!Number.isFinite(requestTimeoutMs) || requestTimeoutMs < 1 || requestTimeoutMs > 120000) throw Error("Invalid download timeout.");
  const request = (name, read) => boundedRequest(signal, requestTimeoutMs, async attemptSignal => {
    const options = { signal: attemptSignal, cache: "no-store", redirect: "error" };
    return read(await fetcher(base + name, options), attemptSignal);
  }, () => onRetry(name));
  const file = validateReleaseFile(await request("manifest.json", readManifest), platform, base);
  const parts = [];
  let loaded = 0;
  for (const [index, part] of file.parts.entries()) {
    signal.throwIfAborted();
    const data = await request(part, (response, attemptSignal) => readExactPart(response,
      Math.min(DOWNLOAD_CHUNK_SIZE, file.size - index * DOWNLOAD_CHUNK_SIZE), attemptSignal));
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

// A status probe is a reachability/length check, not proof of a verified download.
async function checkReleaseAvailability({base, signal, fetcher = fetch, requestTimeoutMs = REQUEST_TIMEOUT_MS}) {
  const request = (name, method, read) => boundedRequest(signal, requestTimeoutMs, async attemptSignal => {
    const response = await fetcher(base + name, {method, signal:attemptSignal, cache:"no-store", redirect:"error"});
    return read(response, attemptSignal);
  }, () => {});
  const manifest = await request("manifest.json", "GET", readManifest);
  const files = ["windows","android"].map(platform => validateReleaseFile(manifest, platform, base));
  const checks = files.flatMap(file => file.parts.map((part, index) => ({
    part, size: Math.min(DOWNLOAD_CHUNK_SIZE, file.size - index * DOWNLOAD_CHUNK_SIZE)
  })));
  const results = await Promise.all(checks.map(({part,size}) => request(part, "HEAD", response => {
    checkHttp(response);
    const length = response.headers.get("content-length");
    const type = response.headers.get("content-type") || "";
    return response.ok && !/text\/html/i.test(type) && (length === null || Number(length) === size);
  }).catch(error => { signal.throwIfAborted(); return false; })));
  return {total:results.length, reachable:results.filter(Boolean).length};
}
export {validateReleaseFile, readExactPart, assembleDownload, checkReleaseAvailability};
