"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { host, siteKey } = require("../shared/protection.cjs");
const { catalog, sources, maxListBytes, maxSnapshotBytes } = require("../shared/brave-list-sources.cjs");

const kinds = new Map(Object.entries({
  subFrame: "subdocument", stylesheet: "stylesheet", script: "script",
  image: "image", font: "font", object: "object", xhr: "xmlhttprequest",
  ping: "ping", cspReport: "csp_report", media: "media",
  webSocket: "websocket", other: "other",
}));

function compile(binding, lists) {
  const filters = new binding.FilterSet();
  for (const text of lists) {
    if (typeof text !== "string" || !text.trim() ||
        Buffer.byteLength(text) > maxListBytes)
      throw new Error("Missing or oversized filter list.");
    // No resources or scriptlets are ever registered with either engine.
    filters.addFilters(text);
  }
  return new binding.Engine(filters);
}

function cosmeticCSS(selectors) {
  if (!Array.isArray(selectors)) return "";
  return [...new Set(selectors)]
    .filter(s => typeof s === "string" && s.length <= 600 &&
      /\S/.test(s) && !/[{};@\\\/\u0000-\u001f\u007f]/.test(s))
    .slice(0, 200)
    .map(selector => selector + "{display:none!important}")
    .join("\n");
}

function buildMatcher(binding, lists, firstPartyLists = []) {
  const engine = compile(binding, [...lists, ...firstPartyLists]);
  // At Standard on first-party traffic, apply only the first-party catalog.
  // Include explicit compatibility exceptions from the other lists as well.
  const normalFirstParty = firstPartyLists.length ? compile(binding, [
    ...firstPartyLists,
    ...lists.map(text => text.split(/\r?\n/).filter(line => line.startsWith("@@")).join("\n")).filter(Boolean),
  ]) : null;
  const match = (details, pageUrl, mode) => {
    if (mode === "off" || details.resourceType === "mainFrame") return false;
    if (!pageUrl || !/^https?:\/\//i.test(pageUrl)) return null;
    const resource = kinds.get(details.resourceType);
    if (!resource || !/^(?:https?|wss?):\/\//i.test(details.url)) return null;
    const destination = host(details.url);
    const page = host(pageUrl);
    if (!destination || !page) return null;
    const firstParty = mode === "standard" && siteKey(destination) === siteKey(page);
    const activeEngine = firstParty ? normalFirstParty : engine;
    if (!activeEngine) return null;
    try {
      // If official first-party filters apply, their decision (including an
      // exception) is final. Do not override it with the built-in URL rules.
      return activeEngine.check(details.url, pageUrl, resource,
        String(details.method ?? "GET").toLowerCase()) === true;
    } catch {
      return null;
    }
  };
  match.styles = (pageUrl, mode) => {
    if (mode === "off" || !/^https?:\/\//i.test(pageUrl ?? "")) return "";
    try {
      // Only ordinary selectors, never procedural actions or injected_script.
      return cosmeticCSS(engine.urlCosmeticResources(pageUrl).hide_selectors);
    } catch {
      return "";
    }
  };
  return match;
}

function readFileBounded(file, limit) {
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size === 0 || stat.size > limit)
    throw new Error("Missing or oversized filter file.");
  const data = fs.readFileSync(file);
  if (data.length !== stat.size) throw new Error("Filter snapshot changed while reading.");
  return data;
}

function readVerifiedSnapshot(directory) {
  const manifest = JSON.parse(readFileBounded(path.join(directory, "brave-snapshot.json"), 65536));
  if (manifest.schema !== 1 || manifest.catalog !== catalog ||
      !Array.isArray(manifest.files) || manifest.files.length !== sources.length)
    throw new Error("Unexpected filter snapshot.");
  const entries = new Map(manifest.files.map(item => [item.name, item]));
  const lists = [], firstParty = [];
  let total = 0;
  for (const source of sources) {
    const entry = entries.get(source.name);
    if (!entry || entry.url !== source.url || entry.group !== source.group ||
        !/^[0-9a-f]{64}$/.test(entry.sha256))
      throw new Error("Unexpected filter source.");
    // Only constant filenames, never a path supplied by a manifest.
    const data = readFileBounded(path.join(directory, source.name), maxListBytes);
    if (data.length !== entry.bytes || createHash("sha256").update(data).digest("hex") !== entry.sha256)
      throw new Error("Filter snapshot checksum mismatch.");
    total += data.length;
    if (total > maxSnapshotBytes) throw new Error("Filter snapshot too large.");
    (source.group === "first-party" ? firstParty : lists).push(data.toString("utf8"));
  }
  return { lists, firstParty };
}

function loadExperimentalMatcher({ packaged, directory }) {
  if (packaged || !directory || !path.isAbsolute(directory)) return null;
  try {
    const binding = require("adblock-rs");
    if (fs.existsSync(path.join(directory, "brave-snapshot.json"))) {
      const snapshot = readVerifiedSnapshot(directory);
      const matcher = buildMatcher(binding, snapshot.lists, snapshot.firstParty);
      matcher.profile = "catalog-snapshot";
      return matcher;
    }
    const lists = ["easylist.txt", "easyprivacy.txt"]
      .map(name => readFileBounded(path.join(directory, name), maxListBytes).toString("utf8"));
    return buildMatcher(binding, lists);
  } catch {
    // Never expose local paths or browsing data in diagnostics.
    console.warn("Ordinal: experimental filter engine unavailable; using built-in filters.");
    return null;
  }
}

module.exports = { buildMatcher, cosmeticCSS, loadExperimentalMatcher, readVerifiedSnapshot };
