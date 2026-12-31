// Explicit, local review tools. No suggestion service, clipboard read or storage.
const QuickTools = (() => {
  const engines = Object.freeze({
    duckduckgo:"https://duckduckgo.com/?q=", google:"https://www.google.com/search?q=",
    bing:"https://www.bing.com/search?q=", brave:"https://search.brave.com/search?q=",
    ecosia:"https://www.ecosia.org/search?q=", startpage:"https://www.startpage.com/sp/search?query=",
    yahoo:"https://search.yahoo.com/search?p=",
  });
  const limit = 12;
  function once(query, engine) {
    if (typeof query !== "string" || query.length > 2000 || !Object.hasOwn(engines,engine)) return "";
    const q=query.trim();
    if (!q || /[\u0000-\u001f\u007f]/.test(q)) return "";
    try { return engines[engine]+encodeURIComponent(q); } catch { return ""; }
  }
  function review(text, tabs = []) {
    if (typeof text !== "string" || text.length > 48000) throw Error("Paste at most 48,000 characters.");
    const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    if (lines.length > 60) throw Error("Review at most 60 lines at a time.");
    const existing=new Set(tabs.map(t=>t.url));
    const seen=new Set(), pages=[];
    let invalid=0, duplicates=0;
    for (const line of lines) {
      if (line.length > 4000 || !/^https?:\/\//i.test(line) || /[\u0000-\u0020\u007f\\]/.test(line)) {invalid++;continue;}
      let u;
      try {u=new URL(line);} catch {invalid++;continue;}
      if (!u.hostname || u.username || u.password || u.href.length > 4000) {invalid++;continue;}
      if (existing.has(u.href) || seen.has(u.href)) {duplicates++;continue;}
      seen.add(u.href);
      pages.push({url:u.href,title:u.hostname});
    }
    return {pages, invalid, duplicates};
  }
  function select(pages, tabs) {
    if (!Array.isArray(pages) || !pages.length || pages.length > limit) throw Error("Choose 1–12 links.");
    const result=review(pages.map(p=>p.url).join("\n"),tabs);
    if (result.pages.length !== pages.length) throw Error("Open tabs changed. Review your links again.");
    return result.pages;
  }
  return {engines,limit,once,review,select};
})();
if (typeof module !== "undefined") module.exports=QuickTools;

function searchOnce(initial="") {
  if (!window.loom && !isAndroid) return;
  const body=modal("Search with another engine");
  const wrapper=element("div","","quick-sensitive");
  const query=element("input","","config-input");
  query.id="once-query"; query.type="search"; query.maxLength=2000; query.value=typeof initial==="string"?initial.slice(0,2000):"";
  query.placeholder="Search words";query.setAttribute("aria-label","Search words");query.autocomplete="off";
  const choice=element("select","","config-input");
  choice.id="once-engine";choice.setAttribute("aria-label","One-time search engine");
  for(const id of Object.keys(QuickTools.engines))choice.append(new Option(searchEngineName(id),id));
  choice.value=Object.hasOwn(QuickTools.engines,state.searchProvider)?state.searchProvider:"duckduckgo";
  const status=element("p","Only the selected service receives your submitted query. Your default stays unchanged.");
  status.setAttribute("role","status");
  const go=button("Search once",()=>{
    const url=QuickTools.once(query.value,choice.value);
    if(!url){status.textContent="Enter a search query of up to 2,000 characters.";return;}
    const action=activeTab()?.url?"new":"navigate";
    closeModal();call(action,url);
  },"secondary");
  go.id="once-submit";
  query.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();go.click();}};
  wrapper.append(query,choice,status,go);body.append(wrapper);query.focus();
}
function linkBasket(initial="") {
  if ((!window.loom && !isAndroid) || state.privateMode) return;
  const body=modal("Open a batch of links");
  const wrapper=element("div","","quick-sensitive");
  const input=element("textarea","","config-input");
  input.id="batch-input";input.rows=5;input.maxLength=48000;input.value=typeof initial==="string"?initial.slice(0,48000):"";
  input.placeholder="One https:// or http:// address per line";
  input.setAttribute("aria-label","Links to review");input.autocomplete="off";input.spellcheck=false;
  const status=element("p","Paste links, then review. Only the first selected page loads immediately; others wait until selected.");
  status.setAttribute("role","status");
  const rows=element("div","","transfer-rows");
  const launch=button("Open selected links",()=>{},"secondary");launch.id="batch-open";launch.disabled=true;
  let reviewed="", pages=[], boxes=[];
  function update(){
    const count=boxes.filter(b=>b.checked).length;
    launch.textContent="Open "+count+" selected links";
    launch.disabled=count<1 || count>QuickTools.limit || input.value!==reviewed;
  }
  function draw(){
    rows.replaceChildren();boxes=[];pages=[];reviewed=input.value;
    try{
      const result=QuickTools.review(reviewed,state.tabs);
      pages=result.pages;
      status.textContent=pages.length+" available · "+result.duplicates+" duplicate or already open · "+result.invalid+" invalid. Select up to 12.";
      pages.forEach((p,i)=>{
        const row=element("label","","bookmark-link");
        const box=element("input");box.type="checkbox";box.checked=i<QuickTools.limit;
        box.onchange=update;boxes.push(box);
        row.append(box,document.createTextNode(" "+p.title),element("small",p.url));
        rows.append(row);
      });
    }catch(error){status.textContent=error.message;}
    update();
  }
  input.oninput=()=>{rows.replaceChildren();pages=[];boxes=[];reviewed="";status.textContent="Review the changed list before opening links.";update();};
  const preview=button("Review links",draw,"side-link","check");preview.id="batch-review";
  launch.onclick=async()=>{
    try {
      if(state.privateMode || input.value!==reviewed)throw Error("Review the links again.");
      const selected=QuickTools.select(pages.filter((_,i)=>boxes[i].checked),state.tabs);
      launch.disabled=true;
      await call("restore-tabs",selected);
      if(launch.isConnected&&!$("modal-backdrop").hidden)closeModal();
    }catch(error){status.textContent=error.message;launch.disabled=true;}
  };
  wrapper.append(input,preview,status,rows,launch);body.append(wrapper);input.focus();
}

async function showHistory() {
  if(!window.loom)return;
  const body=modal("History");
  const wrapper=element("div","","quick-sensitive");
  if(state.privateMode){wrapper.append(element("p","Private windows do not keep a browsing history."));body.append(wrapper);return;}
  const query=element("input","","config-input");query.type="search";query.placeholder="Find pages visited in this window";query.setAttribute("aria-label",query.placeholder);
  const note=element("p","This window only · Recent 250 visited addresses. Nothing is written to disk.");
  const rows=element("div","","transfer-rows");
  let entries=[];
  function draw(){
    rows.replaceChildren();
    const q=query.value.trim().toLowerCase();
    const matches=entries.filter(x=>(x.title+" "+x.url).toLowerCase().includes(q));
    for(const entry of matches){
      const row=button(entry.title,()=>{
        closeModal();
        const tab=state.tabs.find(t=>t.url===entry.url);
        if(tab)call("select",tab.id);else call("new",entry.url);
      },"bookmark-link");
      row.append(element("small",entry.url));rows.append(row);
    }
    if(!matches.length)rows.append(element("p","No matching pages."));
  }
  query.oninput=draw;
  const clear=button("Clear this window’s history",()=>{
    clear.textContent="Confirm clearing this window’s history";
    clear.onclick=async()=>{await call("history-clear");entries=[];draw();clear.disabled=true;};
  },"side-link","x");
  wrapper.append(query,note,rows,clear);body.append(wrapper);
  try{
    const result=await call("history-list");
    if(!wrapper.isConnected)return;
    entries=Array.isArray(result?.entries)?result.entries:[];draw();query.focus();
  }catch{note.textContent="Could not read this window’s history.";}
}
