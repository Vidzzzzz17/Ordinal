function webURL(input) {
  if (!/^https?:\/\//i.test(input) || /[\\\u0000-\u001f]/.test(input)) return "";
  try {
    const url = new URL(input);
    return url.username || url.password ? "" : url.href;
  } catch { return ""; }
}

function destination(input) {
  const text = String(input || "").trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return webURL(text);
  const authority = text.split(/[/?#]/, 1)[0];
  if (/^(?:localhost|(?:[\p{L}\p{N}_-]+\.)+[\p{L}\p{N}_-]+\.?|\[[a-f0-9:.]+\])(?::\d+)?$/iu.test(authority))
    return webURL("https://" + text);
  if (/^[a-z][a-z0-9+.-]*:|^\[[^\]]*:|^[^\s/]+:[^\s/]*@|^[^\s/]+\.[^\s/]+:|^\/\//i.test(text)) return "";
  return "https://duckduckgo.com/?q=" + encodeURIComponent(text.toWellFormed());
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

module.exports = { destination, webURL, cleanLink };
