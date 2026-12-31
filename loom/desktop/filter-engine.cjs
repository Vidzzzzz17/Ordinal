const { FiltersEngine, Request } = require("@ghostery/adblocker");
const { Worker, isMainThread, parentPort } = require("node:worker_threads");
const fs = require("node:fs/promises");
const path = require("node:path");
const { host, siteKey, deniedHost } = require("../shared/protection.cjs");

const lists = ["easylist", "easyprivacy"];
const maxBytes = 12 * 1024 * 1024;
const day = 24 * 60 * 60 * 1000;
const youtubeSite=site=>["youtube.com","www.youtube.com","m.youtube.com"].includes(site);
const types = { subFrame: "sub_frame", xhr: "xmlhttprequest", webSocket: "websocket" };

async function download(name, fetcher = fetch) {
  const response = await fetcher("https://easylist.to/easylist/" + name + ".txt", {
    redirect: "error", credentials: "omit", signal: AbortSignal.timeout(25000),
  });
  if (!response.ok || !response.body) throw Error("List unavailable");
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxBytes) throw Error("List too large");
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (size < 100000 || !/^\[Adblock Plus[^\]]*\]/i.test(text) ||
      !text.slice(0, 2048).toLowerCase().includes("! title: " + name))
    throw Error("Unexpected list format");
  return text;
}

// Only consume network decisions. Never inject code, apply redirects or rewrite URLs.
function compile(text) {
  return FiltersEngine.parse(text, { loadCosmeticFilters: false });
}
if (!isMainThread && require("node:worker_threads").workerData === "ordinal-filters") {
  Promise.all(lists.map(name => download(name))).then(parts => {
    const engine = compile(parts.join("\n"));
    if (engine.getFilters().networkFilters.length < 15000) throw Error("Incomplete lists");
    parentPort.postMessage(engine.serialize());
  }).catch(() => parentPort.postMessage(null));
}

function build() {
  return new Promise((resolve, reject) => {
    const worker = new Worker(__filename, { workerData: "ordinal-filters" });
    const timeout = setTimeout(() => worker.terminate(), 60000);
    worker.once("message", data => data ? resolve(data) : reject(Error("Filter update failed")));
    worker.once("error", reject);
    worker.once("exit", () => { clearTimeout(timeout); reject(Error("Filter worker stopped")); });
  });
}

class NetworkFilters {
  constructor(dir, publish, builder = build) {
    this.file = path.join(dir, "network-filters-v1.bin");
    this.publish = publish;
    this.builder = builder;
    this.status = { updated: 0, refreshing: false, failed: false };
  }
  async restore() {
    try {
      const stat = await fs.stat(this.file);
      if (stat.size > maxBytes * 3) return;
      const engine = FiltersEngine.deserialize(new Uint8Array(await fs.readFile(this.file)));
      if (!this.engine) {
        this.engine = engine;
        this.status.updated = stat.mtimeMs;
        this.publish();
      }
    } catch { /* First run or incompatible cache. The bundled rules always work. */ }
  }
  async refresh(automatic = false) {
    if (this.status.refreshing || (automatic && Date.now() - this.status.updated < day)) return;
    this.status.refreshing = true;
    this.publish();
    const tmp = this.file + ".tmp";
    try {
      const data = await this.builder();
      const engine = FiltersEngine.deserialize(data);
      await fs.writeFile(tmp, data, { mode: 0o600 });
      await fs.rename(tmp, this.file);
      this.engine = engine;
      this.status.updated = Date.now();
      this.status.failed = false;
    } catch {
      this.status.failed = true;
      await fs.unlink(tmp).catch(() => {});
    } finally {
      this.status.refreshing = false;
      this.publish();
    }
  }
  blocked(url, sourceUrl, site, mode, type) {
    if (mode === "off" || type === "mainFrame") return "";
    const target = host(url);
    if (!target) return "";
    if (this.engine && (mode === "aggressive" || siteKey(target) !== siteKey(site) || (youtubeSite(site) && youtubeSite(target)))) {
      try {
        const request = Request.fromRawDetails({ url, sourceUrl, type: types[type] || type });
        const decision = this.engine.match(request);
        if (decision.exception && !decision.match) return "";
        if (decision.match) return target;
      } catch { /* Fall back to the bundled matcher. */ }
    }
    return deniedHost(url, site, mode);
  }
}
module.exports = { NetworkFilters, compile, download };
