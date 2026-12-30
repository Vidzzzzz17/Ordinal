// Read only the tabs supplied by the current window; never store or transmit URLs.
function tabLibraryGroups(tabs, query, duplicatesOnly = false) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const counts = new Map();
  const groups = new Map();
  for (const tab of tabs) {
    if (tab.url) counts.set(tab.url, (counts.get(tab.url) || 0) + 1);
  }
  for (const tab of tabs) {
    if (duplicatesOnly && (!tab.url || counts.get(tab.url) < 2)) continue;
    const haystack = [tab.alias, tab.group, tab.title, tab.url].join(" ").toLowerCase();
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

function showTabLibrary(initial) {
  const body = modal("Tab Library");
  const search = element("input", null, "config-input");
  search.type = "search";
  if (typeof initial === "string") search.value = initial;
  search.placeholder = "Search open tabs by title or address";
  search.setAttribute("aria-label", search.placeholder);
  const status = element("p");
  status.setAttribute("role", "status");
  const results = element("div");
  let duplicatesOnly = false;
  const duplicateFilter = button("Only duplicate addresses", () => {
    duplicatesOnly = !duplicatesOnly;
    duplicateFilter.setAttribute("aria-pressed", String(duplicatesOnly));
    filter();
  }, "side-link");
  duplicateFilter.setAttribute("aria-pressed", "false");
  body.append(search, duplicateFilter, button("Review duplicate tabs",()=>reviewTabs("duplicates"),"side-link","copy"), button("Tab switcher",()=>showRecent(),"side-link","clock-3"), element("p", "Use ↑ and ↓ to move between matches; Enter switches tabs."), status, results);

  function filter() {
    const groups = tabLibraryGroups(state.tabs, search.value, duplicatesOnly);
    results.replaceChildren();
    let matches = 0;
    for (const [host, entries] of groups) {
      results.append(element("h3", host));
      for (const { tab, copies } of entries) {
        matches++;
        const row = button(tab.alias || tab.title || "New tab", () => {
          if (!state.tabs.some((current) => current.id === tab.id)) {
            filter();
            search.focus();
            return;
          }
          closeModal();
          call("select", tab.id);
        }, "bookmark-link");
        const detail = [
          tab.group,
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
      : duplicatesOnly ? "No duplicate addresses match." : "No open tabs match.";
  }
  search.oninput = filter;
  search.onkeydown = (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const rows = [...results.querySelectorAll("button")];
      if (rows.length) {
        event.preventDefault();
        rows[event.key === "ArrowDown" ? 0 : rows.length - 1].focus();
      }
    }
    if (event.key === "Enter" && results.querySelectorAll("button").length === 1) {
      event.preventDefault();
      results.querySelector("button").click();
    }
  };
  results.onkeydown = (event) => {
    if (!["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) return;
    const rows = [...results.querySelectorAll("button")];
    const index = rows.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    if (event.key === "Enter") {
      if (!event.repeat) rows[index].click();
      return;
    }
    const next = index + (event.key === "ArrowDown" ? 1 : -1);
    if (next >= 0 && next < rows.length) rows[next].focus();
    else search.focus();
  };
  filter();
  search.focus();
}

if (typeof module !== "undefined") module.exports = { tabLibraryGroups };
