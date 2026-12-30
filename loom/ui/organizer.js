// A plan contains tab identity and presentation only. Native tabs retain their WebContents.
const TabPlan = (() => {
  function rows(tabs) {
    return tabs.map(t => ({id:t.id, group:t.pinned ? "" : t.group || "", alias:t.alias || "", pinned:!!t.pinned}));
  }
  function cluster(tabs) {
    const blocks = new Map();
    for (const t of tabs) {
      const key = t.group || t;
      if (!blocks.has(key)) blocks.set(key,[]);
      blocks.get(key).push(t);
    }
    return Array.from(blocks.values()).flat();
  }
  function group(tabs, ids, name) {
    const selected = new Set(ids);
    const clean = name.trim().slice(0,40);
    return cluster(rows(tabs).map(t => selected.has(t.id) && !t.pinned ? {...t,group:clean} : t));
  }
  function move(tabs,id,target,after) {
    const order = rows(tabs);
    const from = order.find(t=>t.id===id), to = order.find(t=>t.id===target);
    if (!from || !to || from===to || from.pinned!==to.pinned) return null;
    order.splice(order.indexOf(from),1);
    from.group = to.group;
    order.splice(order.indexOf(to)+(after?1:0),0,from);
    return order;
  }
  function apply(tabs, plan) {
    if (!Array.isArray(plan) || plan.length!==tabs.length) return null;
    const remaining = new Map(tabs.map(t=>[t.id,t]));
    const ordered = [];
    let regular = false;
    for (const row of plan) {
      const t = remaining.get(row?.id);
      if (!t || !!t.pinned!==row.pinned || (t.pinned && (regular || row.group)) ||
          typeof row.group!=="string" || row.group.length>40 ||
          typeof row.alias!=="string" || row.alias.length>80) return null;
      if (!t.pinned) regular=true;
      remaining.delete(t.id);
      ordered.push(t);
    }
    ordered.forEach((t,i)=>{t.group=plan[i].group; t.alias=plan[i].alias;});
    return ordered;
  }
  return { rows, cluster, move, group, apply };
})();
if (typeof module !== "undefined") module.exports = TabPlan;

const folded = new Set();
let dragTab = "";
function submitTabs(plan) {
  if (!plan) return toast("Move a pinned tab within the pinned section.");
  if (!$("modal-backdrop").hidden) closeModal();
  call("organize",plan).then(result => { if (result?.error) toast(result.error); });
}
function moveTab(id,step) {
  const index = state.tabs.findIndex(t=>t.id===id);
  const target = state.tabs[index+step];
  if (index<0 || !target) return;
  folded.delete(target.group);
  submitTabs(TabPlan.move(state.tabs,id,target.id,step>0));
}
function tabDrag(row,tab) {
  row.dataset.tabId = tab.id;
  if (tab.group) row.classList.add("grouped");
  row.addEventListener("keydown", e=>{
    if (!e.altKey || !["ArrowDown","ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    moveTab(tab.id,e.key==="ArrowDown"?1:-1);
  });
  if (isAndroid) return;
  row.draggable = true;
  row.ondragstart = e => {
    dragTab = tab.id;
    e.dataTransfer.setData("text/plain","Ordinal tab");
    e.dataTransfer.effectAllowed="move";
  };
  row.ondragover = e => {
    if (!dragTab || tab.id===dragTab) return;
    e.preventDefault();
    row.dataset.place = e.clientY > row.getBoundingClientRect().top+row.offsetHeight/2 ? "after":"before";
  };
  row.ondragleave = () => { delete row.dataset.place; };
  row.ondragend = () => { dragTab=""; document.querySelectorAll("[data-place]").forEach(r=>delete r.dataset.place); };
  row.ondrop = e => {
    e.preventDefault();
    if (dragTab && dragTab!==tab.id) submitTabs(TabPlan.move(state.tabs,dragTab,tab.id,row.dataset.place==="after"));
    row.ondragend();
  };
}
function renderSection(s,tab,seen,counts,activeGroup) {
  const name=tab.group;
  if (tab.pinned && !seen.has(null)) {
    seen.add(null);
    $("tabs").append(element("div","Pinned","tab-divider"));
  }
  if (!tab.pinned && !name && seen.has(null) && !seen.has("")) {
    seen.add("");
    $("tabs").append(element("div","Open tabs","tab-divider"));
  }
  if (!name) return true;
  if (!seen.has(name)) {
    seen.add(name);
    const header=element("div","","group-heading");
    const toggle=button("",()=>{
      if (folded.has(name)) folded.delete(name); else folded.add(name);
      render(state);
    },"group-toggle",folded.has(name)?"chevron-right":"chevron-down");
    toggle.append(element("span",name),element("small",String(counts.get(name))));
    toggle.setAttribute("aria-expanded",String(!folded.has(name)));
    toggle.title=name;
    if (activeGroup===name) header.classList.add("current");
    const options=button("",()=>organizeTabs(null,name),"group-options","ellipsis");
    options.setAttribute("aria-label","Manage "+name);
    header.append(toggle,options);
    $("tabs").append(header);
  }
  return !folded.has(name);
}
function organizeTabs(id=null,group="") {
  const tab = state.tabs.find(t=>t.id===id);
  const body = modal(tab ? "Organize tab" : group || "Vertical tabs");
  const name = element("input","","config-input");
  name.placeholder="Group name";
  name.maxLength=40;
  name.setAttribute("aria-label","Group name");
  name.value=tab?.group || group;
  const hint = element("p", "Choose tabs and name a group. Pinned tabs stay at the top.");
  hint.setAttribute("role","status");
  const alias = element("input","","config-input");
  if (tab) {
    alias.placeholder = "Custom tab name";
    alias.setAttribute("aria-label",alias.placeholder);
    alias.maxLength=80;
    alias.value=tab.alias || "";
    const movement=element("div","","transfer-actions");
    for (const [label, step] of [["Move up",-1],["Move down",1]]) {
      const adjacent=state.tabs[state.tabs.indexOf(tab)+step];
      const move=button(label,()=>moveTab(tab.id,step),"list-filter");
      move.disabled=!adjacent || !!adjacent.pinned!==!!tab.pinned;
      movement.append(move);
    }
    body.append(alias,movement);
    if (tab.pinned) body.append(element("p","Unpin this tab to group it."));
  }
  const list = element("div","","transfer-rows");
  const fields = new Map();
  const groups = [...new Set(state.tabs.map(t=>t.group).filter(Boolean))];
  if (!tab?.pinned) {
    body.append(hint,name);
    if (groups.length) {
      const picker = element("select","","config-input");
      picker.setAttribute("aria-label","Existing group");
      picker.append(new Option("Choose an existing group",""));
      for (const key of groups) picker.append(new Option(key,key));
      picker.onchange=()=>{name.value=picker.value;};
      body.append(picker);
    }
    for (const item of state.tabs.filter(t=>!t.pinned)) {
      const line = element("label","","bookmark-link");
      const field=element("input");
      field.type="checkbox";
      field.checked=tab ? item.id===id : group ? item.group===group : item.id===state.active;
      fields.set(item.id,field);
      line.append(field,document.createTextNode(" "+(item.alias || item.title || "New tab")));
      if (item.group) line.append(element("small",item.group));
      list.append(line);
    }
    body.append(list);
  }
  function save(clear) {
    const ids=[...fields].filter(([,f])=>f.checked).map(([id])=>id);
    const clean = clear ? "" : OrdinalSpaces.label(name.value,40);
    if (!tab?.pinned && (!ids.length || (!clean && !clear && !tab))) {
      hint.textContent="Select at least one tab and enter a group name.";
      return;
    }
    const plan=TabPlan.group(state.tabs,ids,clean);
    const edited=plan.find(t=>t.id===id);
    if (edited) edited.alias=OrdinalSpaces.label(alias.value,80);
    folded.delete(clean);
    submitTabs(plan);
  }
  body.append(button(tab ? "Save tab" : "Save group",()=>save(false),"secondary"));
  if (group || tab?.group) body.append(button("Ungroup selected tabs",()=>save(true),"side-link","minus"));
  if (!tab && !group) {
    body.append(button("Tab switcher",()=>showRecent(),"side-link","clock-3"),button("Memory saver",()=>reviewTabs("sleep"),"side-link","moon"));
    body.append(button("Group tabs by website",()=>{
      const sites=new Map();
      for (const t of state.tabs) {
        if (!t.url || t.pinned || t.group) continue;
        let host;
        try { host=new URL(t.url).hostname; } catch { continue; }
        if (!host || host.length>40) continue;
        if (!sites.has(host)) sites.set(host,[]);
        sites.get(host).push(t.id);
      }
      const plan=TabPlan.rows(state.tabs);
      let matched=false;
      for (const [host,ids] of sites) if (ids.length>1) {
        matched=true;
        for (const row of plan) if (ids.includes(row.id)) row.group=host;
        folded.delete(host);
      }
      if (matched) submitTabs(TabPlan.cluster(plan));
      else hint.textContent="Open two ungrouped pages on the same website first.";
    },"side-link","globe"));
    if (groups.length) body.append(button("Collapse all groups",()=>{groups.forEach(g=>folded.add(g));closeModal();render(state);},"side-link","chevron-right"),
      button("Expand all groups",()=>{folded.clear();closeModal();render(state);},"side-link","chevron-down"));
  }
  if (!state.privateMode) body.append(button("Research selected tabs",()=>researchDesk([...fields].filter(([,f])=>f.checked).map(([id])=>id).concat(tab?.pinned?[id]:[])),"side-link","reader"));
  (tab ? alias : name).focus();
}
