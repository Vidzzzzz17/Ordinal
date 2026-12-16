// Read only the tabs supplied by the current window; never store or transmit URLs.
function tabLibraryGroups(tabs, query) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const counts = new Map();
  const groups = new Map();
  for (const tab of tabs) {
    if (tab.url) counts.set(tab.url, (counts.get(tab.url) || 0) + 1);
  }
  for (const tab of tabs) {
    const haystack = [tab.title, tab.url].join(" ").toLowerCase();
    if (!terms.every((term) => haystack.includes(term))) continue;
    let host = "New tabs";
    if (tab.url) {
      try { host = new URL(tab.url).hostname || "Other pages"; }
      catch { host = "Other pages"; }
    }
    if (!groups.has(host)) groups.set(host, []);
    groups.get(host).push({ tab, copies: counts.get(tab.url) || 0 });
  }
  return groups;
}

function showTabLibrary() {
  const body = modal("Tab Library");
  const search = element("input", null, "config-input");
  search.type = "search";
  search.placeholder = "Search open tabs by title or address";
  search.setAttribute("aria-label", search.placeholder);
  const status = element("p");
  status.setAttribute("role", "status");
  const results = element("div");
  body.append(search, status, results);

  function filter() {
    const groups = tabLibraryGroups(state.tabs, search.value);
    results.replaceChildren();
    let matches = 0;
    for (const [host, entries] of groups) {
      results.append(element("h3", host));
      for (const { tab, copies } of entries) {
        matches++;
        const row = button(tab.title || "New tab", () => {
          closeModal();
          call("select", tab.id);
        }, "bookmark-link");
        const detail = [
          tab.id === state.active ? "Current tab" : "",
          copies > 1 ? copies + " tabs with this exact address" : "",
          tab.url,
        ].filter(Boolean).join(" · ");
        if (detail) row.append(element("small", detail));
        results.append(row);
      }
    }
    status.textContent = matches
      ? matches + (matches === 1 ? " open tab found" : " open tabs found")
      : "No open tabs match.";
  }
  search.oninput = filter;
  search.onkeydown = (event) => {
    if (event.key === "Enter" && results.querySelectorAll("button").length === 1) {
      event.preventDefault();
      results.querySelector("button").click();
    }
  };
  filter();
  search.focus();
}

if (typeof module !== "undefined") module.exports = { tabLibraryGroups };
