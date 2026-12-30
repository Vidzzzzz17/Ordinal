const fs = require("node:fs");
const path = require("node:path");
const { domainToASCII } = require("node:url");
const { isIP } = require("node:net");
const read = (file) =>
  fs.readFileSync(path.join(__dirname, "filters", file), "utf8").trim();
const list = new Set(require("./blocked-hosts.json"));
for (const line of read("light.txt").split(/\r?\n/)) {
  const match = /^\|\|([a-z0-9.-]+)\^$/.exec(line);
  if (match) list.add(match[1]);
}
const suffixes = new Set();
for (const line of read("public_suffix_list.dat").split(/\r?\n/)) {
  if (!line || line.startsWith("//")) continue;
  const prefix = line.startsWith("!") ? "!" : line.startsWith("*.") ? "*." : "";
  suffixes.add(prefix + domainToASCII(line.slice(prefix.length)));
}
const paths = new RegExp(read("paths.txt"), "i");
// Keep playback (including googlevideo and the player API) out of these rules.
const youtubeAdPaths = new RegExp(read("youtube-ad-paths.txt"));
const youtubeHost = (name) =>
  name === "youtube.com" || name === "www.youtube.com" || name === "m.youtube.com";
const standard = read("standard.css");
const youtubeCards = read("youtube-cards.css");
const styles = {
  standard,
  aggressive: standard + "\n" + read("aggressive.css"),
  off: "",
};
const valid = (mode) => Object.hasOwn(styles, mode);
function host(raw) {
  try {
    const url = new URL(raw);
    return /^(https?|wss?):$/.test(url.protocol)
      ? url.hostname.replace(/\.+$/, "")
      : "";
  } catch {
    return "";
  }
}
function siteKey(h) {
  if (!h || isIP(h) || h.startsWith("[")) return h;
  const labels = h.split(".");
  for (let i = 0; i < labels.length - 1; i++) {
    const tail = labels.slice(i).join(".");
    if (suffixes.has("!" + tail)) return tail;
    if (
      suffixes.has(tail) ||
      suffixes.has("*." + labels.slice(i + 1).join("."))
    )
      return labels.slice(Math.max(0, i - 1)).join(".");
  }
  return labels.slice(-2).join(".");
}
function cosmeticStyles(mode, site) {
  const css = styles[mode] || "";
  return css && youtubeHost(site) ? css + "\n" + youtubeCards : css;
}

function deniedHost(raw, site = "", mode = "standard") {
  if (mode === "off") return "";
  const h = host(raw);
  if (!h) return "";
  const youtube = youtubeHost(site) && youtubeHost(h);
  if (youtube || site || mode === "aggressive") {
    const pathname = new URL(raw).pathname;
    if (youtube && youtubeAdPaths.test(pathname)) return h;
    if (paths.test(pathname) && (mode === "aggressive" || (site && siteKey(h) !== siteKey(site)))) return h;
  }
  for (let d = h; d;) {
    if (list.has(d))
      return mode === "standard" && site && siteKey(h) === siteKey(site)
        ? ""
        : h;
    const dot = d.indexOf(".");
    if (dot < 0) break;
    d = d.slice(dot + 1);
  }
  return "";
}
class Preferences {
  constructor(file) {
    this.file = file;
    this.defaultMode = "standard";
    this.sites = new Map();
    if (file && fs.existsSync(file)) {
      try {
        const config = JSON.parse(fs.readFileSync(file, "utf8"));
        if (valid(config.defaultMode)) this.defaultMode = config.defaultMode;
        for (const [site, mode] of Object.entries(config.sites || {}))
          if (site && valid(mode)) this.sites.set(site, mode);
      } catch {}
    }
  }
  get(site) {
    return this.sites.get(site) || this.defaultMode;
  }
  change(site, mode) {
    if (site && mode === "default") this.sites.delete(site);
    else if (!valid(mode)) return false;
    else if (site) this.sites.set(site, mode);
    else this.defaultMode = mode;
    if (this.file)
      fs.writeFileSync(
        this.file,
        JSON.stringify({
          defaultMode: this.defaultMode,
          sites: Object.fromEntries(this.sites),
        }),
      );
    return true;
  }
}
module.exports = {
  Preferences,
  host,
  deniedHost,
  siteKey,
  styles, cosmeticStyles,
  ruleCount: list.size,
};
