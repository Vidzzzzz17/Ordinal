// Shared by the Windows and Android shells. Private windows never open this store.
const ReadingList = (() => {
  const key = "ordinal-reading-v1";
  const limit = 300;
  function page(tab) {
    if (typeof tab?.url !== "string" || tab.url.length > 4096) return null;
    try {
      const url = new URL(tab.url);
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return null;
      return { url: url.href, title: String(tab.title || url.hostname).trim().slice(0, 200) || url.hostname, read: tab.read === true };
    } catch { return null; }
  }

  function open(storage, privateMode) {
    if (privateMode) return null;
    function list() {
      const data = JSON.parse(storage.getItem(key) || "[]");
      if (!Array.isArray(data)) throw Error("Invalid list");
      const seen = new Set();
      return data.slice(0, limit).map(page).filter(item => {
        if (!item || seen.has(item.url)) return false;
        seen.add(item.url);
        return true;
      });
    }
    function update(action, tab) {
      const entry = page(tab);
      if (!entry) throw Error("Choose a web page first.");
      const items = list();
      const i = items.findIndex(it => it.url === entry.url);
      if (action === "save") {
        if (i !== -1) return "Already in your reading list";
        if (items.length >= limit) return "Remove a page before saving another.";
        items.unshift({ ...entry, read: false });
      } else if (action === "remove" && i >= 0) items.splice(i, 1);
      else if (action === "toggle" && i >= 0) items[i].read = !items[i].read;
      else return "This entry changed.";
      storage.setItem(key, JSON.stringify(items));
      return action === "save" ? "Saved for later" : "";
    }
    return { list, update };
  }

  function matches(items, text, filter) {
    const words = text.toLowerCase().trim().split(/\s+/);
    return items.filter(item => (filter === "all" || item.read === (filter === "read")) &&
      words.every(term => (item.title + " " + item.url + " " + (item.folder || "")).toLowerCase().includes(term)));
  }
  return { open, page, matches };
})();
if (typeof module !== "undefined") module.exports = ReadingList;
