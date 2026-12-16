/* Saved page collections, not browser profiles. Shared by the Windows and Android shells. */
(function (root) {
  "use strict";
  const MAX_SPACES = 24;
  const MAX_LINKS = 50;
  const MAX_MARKDOWN = 256_000;
  const storageKey = "ordinal-spaces-v1";
  function label(value, max) {
    return typeof value === "string"
      ? value.replace(/[\s\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, " ").trim().slice(0, max)
      : "";
  }
  function safePage(value) {
    if (typeof value !== "string" || value.length > 4000 || /[\u0000-\u0020\u007f\\]/.test(value))
      return "";
    if (!/^https?:\/\//i.test(value)) return "";
    try {
      const url = new URL(value);
      return url.hostname && !url.username && !url.password && url.href.length <= 4000 ? url.href : "";
    } catch {
      return "";
    }
  }
  function cleanLinks(values) {
    if (!Array.isArray(values)) return [];
    const found = new Map();
    for (const value of values.slice(0, MAX_LINKS * 2)) {
      const url = safePage(value?.url);
      if (url && !found.has(url))
        found.set(url, { url, title: label(value.title, 160) || new URL(url).hostname });
      if (found.size === MAX_LINKS) break;
    }
    return Array.from(found.values());
  }
  function read(storage) {
    const raw = storage.getItem(storageKey);
    if (raw === null) return [];
    const groups = JSON.parse(raw);
    if (!Array.isArray(groups)) throw new Error("Could not read saved Spaces.");
    return groups.slice(0, MAX_SPACES).flatMap((group) => {
      const name = label(group?.name, 64);
      return name ? [{ name, links: cleanLinks(group.links) }] : [];
    });
  }
  function write(storage, groups) {
    storage.setItem(storageKey, JSON.stringify(groups));
  }
  function arcMarkdown(markdown) {
    if (typeof markdown !== "string" || markdown.length > MAX_MARKDOWN)
      throw new Error("Use a Markdown export under 250 KB.");
    const sections = [{ name: "Arc links", links: [] }];
    let current = sections[0], level = 0, fence = "", omitted = 0;
    for (const line of markdown.split(/\r?\n/)) {
      const marker = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
      if (marker && !fence) { fence = marker[1]; continue; }
      if (marker && fence && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) {
        fence = ""; continue;
      }
      if (fence) continue;
      const heading = /^\s{0,3}(#{2,6})\s+(.+?)\s*#*\s*$/.exec(line);
      if (heading && (!level || heading[1].length <= level)) {
        level = heading[1].length;
        const name = label(heading[2], 64);
        if (name) {
          current = { name, links: [] };
          sections.push(current);
        }
        continue;
      }
      const link = /^\s*(?:(?:[-*+]\s+|\d+[.)]\s+))?\[(.+)\]\(\s*(?:<([^<>]+)>|(\S+?))\s*(?:["'][^"']*["'])?\s*\)\s*$/.exec(line);
      if (!link) continue;
      const url = safePage(link[2] || link[3]);
      if (!url) { omitted++; continue; }
      if (current.links.some((entry) => entry.url === url)) continue;
      if (current.links.length >= MAX_LINKS) { omitted++; continue; }
      current.links.push({ url, title: label(link[1], 160) || new URL(url).hostname });
    }
    const nonEmpty = sections.filter((group) => group.links.length);
    for (const group of nonEmpty.slice(MAX_SPACES)) omitted += group.links.length;
    return { groups: nonEmpty.slice(0, MAX_SPACES), omitted };
  }
  function addGroups(existing, additions) {
    if (existing.length + additions.length > MAX_SPACES)
      throw new Error("Spaces is full (24 collections). Remove a Space or import fewer sections.");
    const names = new Set(existing.map((g) => g.name.toLowerCase()));
    return existing.concat(additions.map((g) => {
      const base = label(g.name, 64);
      if (!base) throw new Error("Enter a Space name.");
      let name = base, i = 2;
      while (names.has(name.toLowerCase())) {
        const suffix = " (" + i++ + ")";
        name = base.slice(0, 64 - suffix.length) + suffix;
      }
      names.add(name.toLowerCase());
      return { name, links: cleanLinks(g.links) };
    }));
  }
  const api = { MAX_LINKS, MAX_MARKDOWN, safePage, cleanLinks, label, read, write, arcMarkdown, addGroups };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.OrdinalSpaces = api;
})(globalThis);
