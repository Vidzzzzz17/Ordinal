"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { host, siteKey } = require("../shared/protection.cjs");

const MAX_LIST_BYTES = 4 * 1024 * 1024;
const kinds = new Map(Object.entries({
  subFrame: "subdocument", stylesheet: "stylesheet", script: "script",
  image: "image", font: "font", object: "object", xhr: "xmlhttprequest",
  ping: "ping", cspReport: "csp_report", media: "media",
  webSocket: "websocket", other: "other",
}));

function buildMatcher(binding, lists) {
  const filters = new binding.FilterSet();
  for (const text of lists) {
    if (typeof text !== "string" || !text.trim() ||
        Buffer.byteLength(text) > MAX_LIST_BYTES)
      throw new Error("Missing or oversized filter list.");
    filters.addFilters(text, { rule_types: binding.RuleTypes.NETWORK_ONLY });
  }
  const engine = new binding.Engine(filters);
  return (details, pageUrl, mode) => {
    if (mode === "off" || details.resourceType === "mainFrame") return false;
    if (!pageUrl || !/^https?:\/\//i.test(pageUrl)) return null;
    const resource = kinds.get(details.resourceType);
    if (!resource || !/^(?:https?|wss?):\/\//i.test(details.url)) return null;
    const destination = host(details.url);
    const page = host(pageUrl);
    if (!destination || !page) return null;
    // Let the existing narrowly scoped YouTube rules handle first-party
    // requests on Standard. Aggressive also consults the engine for 1p.
    if (mode === "standard" && siteKey(destination) === siteKey(page)) return null;
    try {
      return engine.check(details.url, pageUrl, resource,
        String(details.method ?? "GET").toLowerCase()) === true;
    } catch {
      return null;
    }
  };
}

function readList(directory, name) {
  const file = path.join(directory, name);
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size === 0 || stat.size > MAX_LIST_BYTES)
    throw new Error("Missing or oversized filter list.");
  return fs.readFileSync(file, "utf8");
}

function loadExperimentalMatcher({ packaged, directory }) {
  if (packaged || !directory || !path.isAbsolute(directory)) return null;
  try {
    const lists = ["easylist.txt", "easyprivacy.txt"].map(name => readList(directory, name));
    return buildMatcher(require("adblock-rs"), lists);
  } catch {
    // Never expose paths or addresses in diagnostics. Keep default protection.
    console.warn("Ordinal: experimental filter engine unavailable; using built-in filters.");
    return null;
  }
}

module.exports = { buildMatcher, loadExperimentalMatcher };
