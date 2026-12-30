// No history database. These stacks belong to the current window only.
const TabTools = (() => {
  function track() {
    let recent = [];
    const closed = [];
    function update(before, after) {
      const live = new Set(after.tabs.map(t=>t.id));
      recent = recent.filter(id=>live.has(id) && id!==after.active);
      if (live.has(after.active)) recent.unshift(after.active);
      if (after.privateMode || before.privateMode) {
        closed.length = 0;
        return;
      }
      const gone = before.tabs.filter(t=>!live.has(t.id) && /^https?:\/\//i.test(t.url));
      for (const tab of gone) {
        closed.unshift({id:tab.id, title:tab.title, url:tab.url, alias:tab.alias || "", group:tab.group || "",
          pinned:!!tab.pinned, muted:!!tab.muted});
      }
      if (closed.length>25) closed.length=25;
    }
    function ordered(state) {
      const byId = new Map(state.tabs.map(t=>[t.id,t]));
      const sorted = [];
      for (const id of recent) {
        if (byId.has(id)) sorted.push(byId.get(id));
        byId.delete(id);
      }
      return sorted.concat([...byId.values()]);
    }
    return { closed,update,ordered };
  }

  function protectedTab(s,t) {
    return !t.url || t.id===s.active || !!s.panes?.includes(t.id) || t.pinned || t.loading || t.audible;
  }

  function candidates(s,mode) {
    const free = t => !protectedTab(s,t);
    if (mode==="sleep") return s.tabs.filter(t=>free(t) && !t.sleeping && !t.error);
    if (mode!=="duplicates") return [];
    const keep = new Set(s.tabs.filter(t=>!free(t)).map(t=>t.url));
    // Prefer a live copy to a sleeping copy even when the sleeping tab is earlier.
    const retained = new Set();
    for (const t of [...s.tabs.filter(t=>!t.sleeping), ...s.tabs.filter(t=>t.sleeping)]) {
      if (!keep.has(t.url)) { retained.add(t.id); keep.add(t.url); }
    }
    return s.tabs.filter(t=>free(t) && !retained.has(t.id));
  }

  function filter(tabs, query) {
    const terms = query.toLowerCase().trim().split(/\s+/);
    return tabs.filter(tab=>{
      const text=[tab.title,tab.alias,tab.group,tab.url].join(" ").toLowerCase();
      return terms.every(term=>text.includes(term));
    });
  }

  function sidebarKey(state,folded) {
    return JSON.stringify([state.active, state.panes, [...folded],
      state.tabs.map(t=>[t.id,t.title,t.url,t.alias,t.group,t.pinned,t.muted,t.sleeping,t.loading,t.audible])]);
  }
  return {track, candidates, filter, sidebarKey};
})();
if (typeof module!=="undefined") module.exports=TabTools;

const tabTrail=TabTools.track();
const closedTabs=tabTrail.closed;
function jumpBack() {
  const previous=tabTrail.ordered(state).find(tab=>tab.id!==state.active);
  if (!previous) return toast("There’s only one tab in this window.");
  closeModal();
  call("select",previous.id);
}
function reopen(items) {
  if (state.privateMode || !closedTabs.length) return toast("No recently closed pages.");
  const chosen=Array.isArray(items) ? items.filter(t=>closedTabs.includes(t)) : [closedTabs[0]];
  if (!chosen.length) return;
  for (const item of chosen) closedTabs.splice(closedTabs.indexOf(item),1);
  closeModal();
  call("restore-tabs",chosen).catch(()=>{
    closedTabs.unshift(...chosen);
    toast("Couldn’t restore the selected tabs.");
  });
}

function showRecent(mode="recent",initial="") {
  if (mode==="closed" && state.privateMode) return;
  const body=modal("Tab switcher");
  const query=element("input","","config-input");
  query.placeholder="Search titles, groups and addresses";
  query.setAttribute("aria-label",query.placeholder);
  query.type="search";
  query.value=initial;
  const choices=element("div","","list-filters");
  const rows=element("div","","switch-results");
  const note=element("small");
  const tools=element("div","","transfer-actions");
  const reopenAll=button("Reopen matches",()=>reopen(matches),"list-filter");
  const clear=button("Clear closed tabs",()=>{closedTabs.length=0;draw();},"list-filter");
  tools.append(reopenAll,clear);
  let matches=[],index=0;
  const filters = [["recent","Recent"],["sleeping","Sleeping"]];
  if (!state.privateMode) filters.push(["closed","Closed"]);
  for (const [key,label] of filters) {
    const b=button(label,()=>{mode=key;query.value="";draw();query.focus();},"list-filter");
    b.dataset.view=key;
    choices.append(b);
  }
  body.append(query,choices,note,rows,tools,
    button("Find across tabs",()=>findAcross(query.value),"side-link","search"),
    button("Memory saver",()=>reviewTabs("sleep"),"side-link","moon"),
    button("Review duplicate tabs",()=>reviewTabs("duplicates"),"side-link","copy"));
  function highlight() {
    Array.from(rows.children).forEach((row,i)=>row.classList.toggle("chosen",i===index));
    rows.children[index]?.scrollIntoView({block:"nearest"});
  }
  function activate(item) {
    if (mode==="closed") return reopen([item]);
    if (!state.tabs.some(t=>t.id===item.id)) return draw();
    closeModal();
    call("select",item.id);
  }
  function draw() {
    for (const b of choices.children) b.setAttribute("aria-pressed",String(b.dataset.view===mode));
    const ordered=tabTrail.ordered(state);
    const source=mode==="closed" ? closedTabs : mode==="sleeping" ? ordered.filter(t=>t.sleeping) :
      ordered.filter(t=>t.id!==state.active).concat(ordered.filter(t=>t.id===state.active));
    matches=TabTools.filter(source,query.value);
    note.textContent=mode==="closed" ? "Last 25 in this window. Restores addresses and labels. Only the first page loads immediately." :
      mode==="sleeping" ? "Sleeping pages reload when you select them." : "Last used first. Press Enter to switch.";
    tools.hidden=mode!=="closed" || !closedTabs.length;
    reopenAll.disabled=!matches.length;
    rows.replaceChildren();
    if (!matches.length) note.textContent="No matching tabs.";
    for (const item of matches) {
      const line=element("div","","reading-row");
      const row=button(item.alias || item.title || "New tab",()=>activate(item),"bookmark-link");
      row.append(element("small",[item.id===state.active && "Current",item.pinned && "Pinned",item.group,item.sleeping && "Sleeping",item.url].filter(Boolean).join(" · ")));
      line.append(row);
      if (mode==="closed") {
        const forget=button("",()=>{closedTabs.splice(closedTabs.indexOf(item),1);draw();},"list-action","x");
        forget.setAttribute("aria-label","Forget "+item.title);
        line.append(forget);
      }
      rows.append(line);
    }
    index=0;
    highlight();
  }
  query.oninput=draw;
  query.onkeydown=e=>{
    if (e.isComposing || !matches.length) return;
    if (e.key==="Enter") {e.preventDefault();activate(matches[index]);return;}
    if (!["ArrowDown","ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    index=(index+(e.key==="ArrowDown"?1:-1)+matches.length)%matches.length;
    highlight();
  };
  draw();
  query.focus();
}

function reviewTabs(mode,id) {
  const sleep=mode==="sleep";
  const body=modal(sleep?"Memory saver":"Review duplicates");
  const candidates=TabTools.candidates(state,mode).filter(tab=>!id || tab.id===id);
  const note=element("p",sleep ? "Release background pages from memory. Selecting a sleeping tab reloads its address." :
    "Only extra copies of the exact same address are listed. One copy will stay open.");
  const warning=element("small","Save your work first. This stops media and discards unsaved forms and page history. Active, pinned, loading and split tabs are excluded.");
  body.append(note,warning);
  if (!candidates.length) {
    body.append(element("p",sleep ? "No eligible background pages." : "No extra copies to close."));
    return;
  }
  const picks=new Map();
  const list=element("div","","transfer-rows");
  const toggle=button("Select all",()=>{
    const next=Array.from(picks.values()).some(b=>!b.checked);
    for (const box of picks.values()) box.checked=next;
    update();
  },"side-link","check");
  const apply=button("",async()=>{
    const selected=candidates.filter(t=>picks.get(t.id).checked);
    const live=new Map(TabTools.candidates(state,mode).map(t=>[t.id,t.url]));
    if (!selected.every(t=>live.get(t.id)===t.url)) {
      note.textContent="Tabs changed. Reopen this review before continuing.";
      apply.disabled=true;
      return;
    }
    apply.disabled=true;
    await call("maintain-tabs",{mode,items:selected.map(t=>({id:t.id,url:t.url}))});
    if (apply.isConnected && !$("modal-backdrop").hidden) closeModal();
  },"secondary");
  function update(){
    const count=Array.from(picks.values()).filter(b=>b.checked).length;
    apply.textContent=(sleep?"Sleep ":"Close ")+count+(count===1?" tab":" tabs");
    apply.disabled=!count;
    toggle.lastChild.textContent=count===picks.size?"Deselect all":"Select all";
  }
  for (const tab of candidates) {
    const row=element("label","","bookmark-link");
    const box=element("input");
    box.type="checkbox";
    box.checked=!!id;
    picks.set(tab.id,box);
    box.onchange=update;
    row.append(box, document.createTextNode(" "+(tab.alias||tab.title||tab.url)),element("small",[tab.group,tab.url].filter(Boolean).join(" · ")));
    list.append(row);
  }
  if (!id) body.append(toggle);
  body.append(list,apply,button("Cancel",closeModal,"side-link","x"));
  update();
}
