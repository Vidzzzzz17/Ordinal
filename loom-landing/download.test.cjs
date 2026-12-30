const {test} = require("node:test");
const assert = require("node:assert/strict");
const {createHash, webcrypto} = require("node:crypto");
let validateReleaseFile, readExactPart, assembleDownload, checkReleaseAvailability;
require("node:test").before(async () => {
  ({validateReleaseFile, readExactPart, assembleDownload, checkReleaseAvailability} = await import("./dist/download-integrity.js"));
});
const size = 8 * 1024 * 1024;
const base = "/downloads/";
const preview = "/workspace-preview/files/";
const fileName = "Ordinal-Windows-0.6.0.exe";
const digest = webcrypto.subtle.digest.bind(webcrypto.subtle);
function fixture(bytes = 1024) {
  const data = new Uint8Array(bytes);
  data.set([77, 90]);
  const parts = Array.from({length: Math.ceil(bytes / size)}, (_, i) =>
    "windows-" + String(i).padStart(2, "0") + ".bin");
  const file = {
    name: fileName,
    size: data.byteLength,
    sha256: createHash("sha256").update(data).digest("hex"),
    parts,
  };
  const manifest = {windows: file};
  let calls = [];
  const fetcher = async (url, options) => {
    calls.push([url, options.cache, options.redirect]);
    if (url === base + "manifest.json") return Response.json(manifest);
    const i = parts.indexOf(url.slice(base.length));
    assert.ok(i >= 0);
    return new Response(data.subarray(i * size, (i + 1) * size));
  };
  return {data, manifest, file, fetcher, calls};
}
test("validated multi-part stable download checks each size and verifies the digest", async () => {
  const f = fixture(size + 1024);
  const progress = [];
  let verified = false;
  const result = await assembleDownload({
    base, platform: "windows", signal: new AbortController().signal,
    fetcher: f.fetcher, digest,
    onProgress: (n) => progress.push(n), onVerify: () => {verified = true;},
  });
  assert.deepEqual(progress, [size, size + 1024]);
  assert.equal(result.blob.size, f.data.length);
  assert.equal(result.file.name, fileName);
  assert.equal(verified, true);
  assert.equal(f.calls.length, 3);
  assert.ok(f.calls.every((c) => c[1] === "no-store" && c[2] === "error"));
});
test("release manifests are channel-bound and reject unsafe names, sizes and parts", () => {
  const f = fixture();
  assert.equal(validateReleaseFile(f.manifest, "windows", base), f.file);
  assert.throws(() => validateReleaseFile(f.manifest, "windows", preview), /invalid/);
  const stableAndroid = { android: { ...f.file, name: "Ordinal-Android-0.6.0.apk", parts: ["android-00.bin"] } };
  assert.equal(validateReleaseFile(stableAndroid, "android", base).name, "Ordinal-Android-0.6.0.apk");
  const previewAndroid = {android: {...stableAndroid.android, name: "Ordinal-Workspace-Preview-Android-0.6.2.apk"}};
  assert.equal(validateReleaseFile(previewAndroid, "android", preview).name, "Ordinal-Workspace-Preview-Android-0.6.2.apk");
  for (const invalid of [
    {name: "../anything.exe"}, {name: "Ordinal-Windows-0.6.0.apk"},
    {name: "Ordinal-Windows-0.5.9.exe"},
    {size: NaN}, {size: 201 * 1024 * 1024}, {size: 0}, {size: 1024.5},
    {parts: ["windows-00.bin", "windows-00.bin"]},
    {parts: ["../../secret"]}, {parts: ["https://example.org/x"]},
    {parts: ["android-00.bin"]},
    {sha256: "1234"},
  ]) assert.throws(() => validateReleaseFile({windows: {...f.file,...invalid}}, "windows", base), /invalid/);
  assert.throws(() => validateReleaseFile({}, "windows", base), /unavailable/);
  assert.throws(() => validateReleaseFile(f.manifest, "constructor", base), /Unknown/);
});
test("short, oversized and unsuccessful chunks fail before hashing or saving", async () => {
  for (const actual of [1023,1025]) {
    await assert.rejects(readExactPart(new Response(new Uint8Array(actual)), 1024, new AbortController().signal),
      actual < 1024 ? /incomplete/ : /unexpected size/);
  }
  await assert.rejects(readExactPart(new Response("",{status: 404}), 1024,new AbortController().signal), /interrupted/);
});
test("corrupt data with wrong magic or digest never produces a file", async () => {
  const f = fixture();
  const options = {base, platform: "windows", signal: new AbortController().signal, fetcher: f.fetcher, digest};
  f.data[0] = 0;
  await assert.rejects(assembleDownload(options), /unexpected format/);
  f.data[0] = 77;
  f.data[100] = 1;
  await assert.rejects(assembleDownload(options), /could not be verified/);
});
test("Cancel during checksum verification never returns a saveable file", async () => {
  const f = fixture(), controller = new AbortController();
  await assert.rejects(assembleDownload({
    base, platform: "windows", signal: controller.signal, fetcher: f.fetcher,
    digest: async (...args) => {
      const hash = await digest(...args);
      controller.abort();
      return hash;
    },
  }), {name:"AbortError"});
});

test("transient CDN failure retries the same chunk exactly once and preserves checksum/progress", async () => {
  const f = fixture(), attempts = [], progress = [], retried = [];
  const fetcher = async (url, options) => {
    attempts.push(url);
    if (url.endsWith("windows-00.bin") && attempts.filter(u => u === url).length === 1)
      return new Response("temporary failure", {status:503});
    return f.fetcher(url, options);
  };
  const result = await assembleDownload({base, platform:"windows", signal:new AbortController().signal, fetcher, digest,
    onRetry:name => retried.push(name), onProgress:loaded => progress.push(loaded)});
  assert.equal(result.blob.size, f.data.length);
  assert.deepEqual(attempts,[base+"manifest.json",base+"windows-00.bin",base+"windows-00.bin"]);
  assert.deepEqual(retried,["windows-00.bin"]);
  assert.deepEqual(progress,[f.data.length]);
});
test("stalled release request times out after one retry instead of leaving the page stuck", async () => {
  let attempts = 0, retries = 0;
  const stall = (_url, {signal}) => new Promise((resolve,reject) => {
    attempts++;
    signal.addEventListener("abort", () => reject(signal.reason), {once:true});
  });
  await assert.rejects(assembleDownload({base, platform:"windows", signal:new AbortController().signal, fetcher:stall, digest,
    requestTimeoutMs:10, onRetry:() => retries++}), /download timed out/i);
  assert.equal(attempts,2); assert.equal(retries,1);
});
test("user cancellation never retries a transient or in-progress request", async () => {
  let attempts = 0, retries = 0;
  const parent = new AbortController();
  const fetcher = (_url, {signal}) => {
    attempts++;
    return new Promise((resolve,reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), {once:true});
      parent.abort();
    });
  };
  await assert.rejects(assembleDownload({base,platform:"windows",signal:parent.signal,fetcher,digest,onRetry:() => retries++}), {name:"AbortError"});
  assert.equal(attempts,1); assert.equal(retries,0);
});
test("huge manifest and corrupt part are refused without retry or saving", async () => {
  let calls = 0;
  const options = {base,platform:"windows",signal:new AbortController().signal,digest};
  await assert.rejects(assembleDownload({...options,fetcher:async () => {calls++;return new Response("x".repeat(33*1024));}}), /too large/);
  assert.equal(calls,1);
  const f = fixture();
  calls=0;
  await assert.rejects(assembleDownload({...options,fetcher:async (url,opts) => {
    calls++;return url.endsWith(".json") ? f.fetcher(url,opts) : new Response(new Uint8Array(1023));
  }}), /incomplete/);
  assert.equal(calls,2);
});
test("status validates channel and exact named files, rejecting HTML fallbacks and wrong lengths", async () => {
  const windows = fixture().file;
  const android = {...windows,name:"Ordinal-Android-0.6.0.apk",parts:["android-00.bin"]};
  const manifest = {windows,android};
  const calls = [];
  const fetcher = async (url,options) => {
    calls.push([url,options.method,options.redirect]);
    if (url.endsWith(".json")) return Response.json(manifest);
    return new Response(null,{headers:{"content-type":url.includes("android")?"text/html":"application/octet-stream","content-length":String(windows.size)}});
  };
  assert.deepEqual(await checkReleaseAvailability({base, signal:new AbortController().signal,fetcher}),{total:2,reachable:1});
  assert.ok(calls.every(c=>c[2]==="error"));
  manifest.android = {...android,parts:["../bad"]};
  calls.length=0;
  await assert.rejects(checkReleaseAvailability({base,signal:new AbortController().signal,fetcher}),/invalid/);
  assert.equal(calls.length,1);
});
