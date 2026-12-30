const { host, siteKey } = require("../shared/protection.cjs");

function without(headers, names) {
  return Object.fromEntries(Object.entries(headers).filter(([name]) => !names.includes(name.toLowerCase())));
}

function crossSite(details, site, mode) {
  if (mode === "off" || details.resourceType === "mainFrame" || !site) return false;
  const target = host(details.url);
  return Boolean(target && siteKey(target) !== siteKey(site));
}

function outgoing(details, site, mode) {
  const thirdParty = crossSite(details, site, mode);
  const headers = without(details.requestHeaders, thirdParty ? ["cookie", "sec-gpc", "referer"] : ["sec-gpc"]);
  headers["Sec-GPC"] = "1";
  if (thirdParty) {
    const ref = Object.entries(details.requestHeaders).find(([key]) => key.toLowerCase() === "referer");
    if (ref && mode !== "aggressive" && host(ref[1])) headers.Referer = new URL(ref[1]).origin + "/";
  }
  return headers;
}

function incoming(details, site, mode) {
  return crossSite(details, site, mode)
    ? without(details.responseHeaders || {}, ["set-cookie", "set-cookie2"])
    : details.responseHeaders;
}

module.exports = { outgoing, incoming, crossSite };
