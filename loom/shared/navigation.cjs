function webURL(input) {
  if (!/^https?:\/\//i.test(input) || /[\\\u0000-\u001f]/.test(input)) return "";
  try {
    const url = new URL(input);
    return url.username || url.password ? "" : url.href;
  } catch { return ""; }
}

const SEARCH_ENGINES = Object.freeze({
  duckduckgo: "https://duckduckgo.com/?q=",
  google: "https://www.google.com/search?q=",
  bing: "https://www.bing.com/search?q=",
  brave: "https://search.brave.com/search?q=",
  ecosia: "https://www.ecosia.org/search?q=",
  startpage: "https://www.startpage.com/sp/search?query=",
  yahoo: "https://search.yahoo.com/search?p=",
});
function validEngine(id) { return typeof id === "string" && Object.hasOwn(SEARCH_ENGINES,id); }

// Classify once so the chosen engine can never receive a typed URL or invalid scheme.
function navigationIntent(input) {
  if (typeof input !== "string" || input.length > 16384) return null;
  const text = input.trim();
  if (!text || /[\\\u0000-\u001f]/.test(text)) return null;
  if (/^https?:\/\//i.test(text)) {
    const url = webURL(text);
    return url ? {kind:"url",url} : null;
  }
  const authority = text.split(/[/?#]/, 1)[0];
  if (/^(?:localhost|(?:[\p{L}\p{N}_-]+\.)+[\p{L}\p{N}_-]+\.?|\[[a-f0-9:.]+\])(?::\d+)?$/iu.test(authority)) {
    const url = webURL("https://" + text);
    return url ? {kind:"url",url} : null;
  }
  if (/^[a-z][a-z0-9+.-]*:|^\[[^\]]*:|^[^\s/]+:[^\s/]*@|^[^\s/]+\.[^\s/]+:|^\/\//i.test(text)) return null;
  return {kind:"query",query:text.toWellFormed()};
}
function destination(input, engine="duckduckgo") {
  const intent = navigationIntent(input);
  if (!intent) return "";
  if (intent.kind === "url") return intent.url;
  return validEngine(engine) ? SEARCH_ENGINES[engine] + encodeURIComponent(intent.query) : "";
}

// OS/application launch arguments may contain only an explicit HTTP(S) URL.
// No search query or privileged scheme is ever inferred from command-line arguments.
function startupURL(args) {
  if (!Array.isArray(args)) return "";
  for (const arg of args) {
    if (typeof arg!=="string" || arg.length>16384) continue;
    const url=webURL(arg);
    if (url) return url;
  }
  return "";
}

// Preserve original encoding and order. Leave signed and authentication URLs intact.
function cleanLink(raw) {
  const href = webURL(raw);
  if (!href) return "";
  const [base, ...fragments] = href.split("#");
  const q = base.indexOf("?");
  if (q === -1) return href;
  const pairs = base.slice(q + 1).split("&");
  const key = pair => pair.split("=", 1)[0];
  if (pairs.some(pair => /^(?:sig|signature|token|code|state|access_token|x-amz-.+|x-goog-.+)$/i.test(key(pair)))) return href;
  const kept = pairs.filter(pair => !/^(?:utm_[a-z_]+|fbclid|gclid|dclid|msclkid|igshid|mc_cid|mc_eid|twclid|gbraid|wbraid|ttclid)$/i.test(key(pair)));
  return base.slice(0, q) + (kept.length ? "?" + kept.join("&") : "") + href.slice(base.length);
}

module.exports = { destination, navigationIntent, startupURL, SEARCH_ENGINES, validEngine, webURL, cleanLink };
