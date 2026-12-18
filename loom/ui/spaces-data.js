/* Saved page collections, not browser profiles. Shared by the Windows and Android shells. */
(function (root) {
  "use strict";
  const MAX_SPACES = 24;
  const MAX_LINKS = 50;
  const MAX_OPEN_SELECTION = 8;
  const MAX_MARKDOWN = 256_000;
  const MAX_BACKUP = 6_000_000;
  const backupName = "Ordinal Spaces.md";
  const backupHeader = "# Ordinal Spaces Backup v1";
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
  const escapeMarkdown = (name) => name.replace(/([\\[\]*_#<>!])/g, "\\$1");
  const unescapeMarkdown = (name) => name.replace(/\\([\\[\]*_#<>!])/g, "$1");
  function backupMarkdown(groups) {
    const lines = [backupHeader, ""];
    for (const group of groups) {
      lines.push("## " + escapeMarkdown(group.name));
      for (const link of cleanLinks(group.links)) {
        lines.push("- [" + escapeMarkdown(link.title) + "](<" + link.url + ">)");
      }
      lines.push("");
    }
    return lines.join("\n");
  }
  function searchLinks(groups, value) {
    const query = label(value, 120).toLowerCase();
    if (!query) return [];
    return groups.flatMap(({ name, links }) => links.filter(({title, url}) =>
      [name, title, url].some((field) => field.toLowerCase().includes(query)),
    ).map((link) => ({ ...link, space: name })));
  }
  function renameGroup(groups, from, value) {
    const name = label(value, 64);
    if (!name) throw new Error("Enter a Space name.");
    if (groups.some((g) => g.name !== from && g.name.toLowerCase() === name.toLowerCase()))
      throw new Error("A Space with that name already exists.");
    if (!groups.some((g) => g.name === from))
      throw new Error("This Space no longer exists.");
    return groups.map((g) => g.name === from ? { ...g, name } : g);
  }
  function arcMarkdown(markdown) {
    if (typeof markdown !== "string") throw new Error("Choose a Markdown document.");
    markdown = markdown.replace(/^\uFEFF/, "");
    const own = markdown.startsWith(backupHeader + "\n") || markdown.startsWith(backupHeader + "\r\n");
    if (markdown.length > (own ? MAX_BACKUP : MAX_MARKDOWN))
      throw new Error(own ? "Use an Ordinal backup under 6 MB." : "Use an Arc export under 250 KB.");
    const sections = [{ name: "Arc links", links: [] }];
    let current = sections[0], level = 0, fence = "", omitted = 0;
    for (const line of markdown.split(/\r?\n/)) {
      const marker = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
      if (marker && !fence) { fence = marker[1]; continue; }
      if (marker && fence && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) {
        fence = ""; continue;
      }
      if (fence) continue;
      if (line.length > 5000) { if (line.trim()) omitted++; continue; }
      const heading = own ? /^## (.+)$/.exec(line) : /^\s{0,3}(#{2,6})\s+(.+?)\s*#*\s*$/.exec(line);
      if (heading && (own || !level || heading[1].length <= level)) {
        level = own ? 2 : heading[1].length;
        const name = label(own ? unescapeMarkdown(heading[1]) : heading[2], 64);
        if (name) {
          current = { name, links: [] };
          sections.push(current);
        }
        continue;
      }
      const link = /^\s*(?:(?:[-*+]\s+|\d+[.)]\s+))?\[(.+)\]\(\s*(?:<([^<>]+)>|(\S+?))\s*(?:["'][^"']*["'])?\s*\)\s*$/.exec(line);
      if (!link) {
        if (/^\s*(?:(?:[-*+]\s+|\d+[.)]\s+))?\[/.test(line)) omitted++;
        continue;
      }
      const url = safePage(link[2] || link[3]);
      if (!url) { omitted++; continue; }
      if (current.links.some((entry) => entry.url === url)) continue;
      if (current.links.length >= MAX_LINKS) { omitted++; continue; }
      current.links.push({ url, title: label(own ? unescapeMarkdown(link[1]) : link[1], 160) || new URL(url).hostname });
    }
    const nonEmpty = sections.filter((group, i) => group.links.length || (own && i > 0));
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
  function openTabPages(tabs) {
    const found = new Map();
    for (const tab of tabs) {
      const url = safePage(tab.url);
      if (url && !found.has(url))
        found.set(url, { id: tab.id, url, title: label(tab.title, 160) || new URL(url).hostname });
    }
    return [...found.values()];
  }
  function confirmOpenTabPages(picked, current) {
    if (!picked.length) throw new Error("Choose at least one page.");
    if (picked.length > MAX_LINKS) throw new Error("Choose up to 50 pages.");
    const urls = new Map(current.map((tab) => [tab.id, safePage(tab.url)]));
    if (picked.some((tab) => !tab.url || urls.get(tab.id) !== tab.url))
      throw new Error("A selected page changed or closed. Go back and review your open tabs again.");
    return cleanLinks(picked);
  }
  function appendToSpace(groups, name, links) {
    if (!groups.some((group) => group.name === name))
      throw new Error("That Space no longer exists. Choose another destination.");
    return groups.map((group) => {
      if (group.name !== name) return group;
      const byUrl = new Map(group.links.map((link) => [link.url, link]));
      for (const link of cleanLinks(links))
        if (!byUrl.has(link.url)) byUrl.set(link.url, link);
      if (byUrl.size > MAX_LINKS) throw new Error("That Space only holds 50 pages. Select fewer pages.");
      return { ...group, links: [...byUrl.values()] };
    });
  }
  function copySavedPage(groups, from, to, value) {
    if (from === to) throw new Error("Choose another Space.");
    const source = groups.find((g) => g.name === from);
    const destination = groups.find((g) => g.name === to);
    const url = safePage(value);
    const link = source && url && cleanLinks(source.links).find((entry) => entry.url === url);
    if (!link || !destination) throw new Error("A saved page or Space changed. Go back and review.");
    if (destination.links.some((entry) => entry.url === url)) throw new Error("This page is already saved in that Space.");
    return appendToSpace(groups, to, [link]);
  }
  function planSpaceOpen(space, selected, currentTabs) {
    if (!space) throw new Error("That Space no longer exists.");
    if (!selected.length || selected.length > MAX_OPEN_SELECTION)
      throw new Error("Choose 1 to " + MAX_OPEN_SELECTION + " saved pages.");
    const wanted = new Set(selected.map(safePage));
    const links = cleanLinks(space.links).filter((link) => wanted.has(link.url));
    if (links.length !== wanted.size)
      throw new Error("Your saved pages changed. Go back and review the Space again.");
    const open = new Map(openTabPages(currentTabs).map((tab) => [tab.url, tab.id]));
    return {
      newUrls: links.filter((link) => !open.has(link.url)).map((link) => link.url),
      existingIds: links.filter((link) => open.has(link.url)).map((link) => open.get(link.url)),
    };
  }
  const api = { copySavedPage, appendToSpace, planSpaceOpen, MAX_OPEN_SELECTION, openTabPages, confirmOpenTabPages, MAX_LINKS, MAX_MARKDOWN, MAX_BACKUP, backupName, safePage, cleanLinks, label, read, write, arcMarkdown, addGroups, backupMarkdown, searchLinks, renameGroup };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.OrdinalSpaces = api;
})(globalThis);
