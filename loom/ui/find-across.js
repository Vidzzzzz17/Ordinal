// Queries are matched in the shell, never interpolated into website scripts.
function matchExcerpt(text,phrase) {
  if (typeof text!=="string" || !phrase.trim()) return null;
  const plain=text.slice(0,100000).replace(/\s+/g," ");
  const query=phrase.trim().replace(/\s+/g," ").slice(0,256);
  const rx=new RegExp(query.replace(/[.*+?^{}$()|[\]\\]/g,"\\$&"),"iu");
  const hit=rx.exec(plain);
  if (!hit) return null;
  const start=hit.index, end=start+hit[0].length;
  return {
    before:(start>60?"…":"")+plain.slice(Math.max(0,start-60),start),
    match:hit[0],after:plain.slice(end,end+90)+(plain.length>end+90?"…":"")
  };
}
if (typeof module!=="undefined") module.exports={matchExcerpt};
let pageReadId=0;
const pageReads=new Map();
function receiveTabText(id,text) {
  pageReads.get(id)?.(text);
}
function readForSearch(tab) {
  const requestId=++pageReadId;
  return new Promise(resolve=>{
    const finish=text=>{
      clearTimeout(timer);
      pageReads.delete(requestId);
      resolve(typeof text==="string"?text:null);
    };
    const timer=setTimeout(()=>finish(null),3000);
    pageReads.set(requestId,finish);
    call("tab-text",{id:tab.id,url:tab.url,requestId}).then(result=>{
      if (!isAndroid) finish(result?.text);
    }).catch(()=>finish(null));
  });
}
function findAcross(initial="") {
  const body=modal("Find across tabs");
  const query=element("input","","config-input");
  query.type="search";
  query.placeholder="Find a phrase inside open pages";
  query.setAttribute("aria-label",query.placeholder);
  query.maxLength=256;
  query.value=initial.slice(0,256);
  query.autocomplete="off";
  query.spellcheck=false;
  const status=element("p","Searches the first 100,000 characters in up to 30 recently used, loaded pages. Searches stay in this window.");
  status.setAttribute("role","status");
  const results=element("div","","switch-results text-matches");
  let generation=0;
  function visit(tab,phrase) {
    const current=state.tabs.find(t=>t.id===tab.id);
    if (!current || current.url!==tab.url || current.sleeping || current.loading || current.error) {
      status.textContent="This tab changed. Run the search again.";
      return;
    }
    closeModal();
    const focus=()=>{
      if (state.active!==tab.id || activeTab()?.url!==tab.url || !$("modal-backdrop").hidden) return;
      openFind();
      if (!findTab) return;
      $("find-text").value=phrase;
      findMatch(false);
    };
    if (state.active===tab.id) return focus();
    const deadline=Date.now()+1500;
    call("select",tab.id);
    const wait=()=>{
      if (state.active===tab.id) focus();
      else if (Date.now()<deadline && $("modal-backdrop").hidden) requestAnimationFrame(wait);
    };
    requestAnimationFrame(wait);
  }
  async function run(){
    const phrase=query.value.trim();
    const seq=++generation;
    results.replaceChildren();
    if (!phrase) {status.textContent="Enter a phrase to search.";return;}
    const tabs=tabTrail.ordered(state).filter(t=>t.url && !t.loading && !t.error && !t.sleeping).slice(0,30);
    let searched=0;
    const valid=()=>seq===generation && query.isConnected && !$("modal-backdrop").hidden;
    for (let i=0;i<tabs.length && valid();i+=3) {
      status.textContent="Searching "+tabs.length+" loaded tabs…";
      const batch=tabs.slice(i,i+3);
      const pieces=await Promise.all(batch.map(readForSearch));
      if (!valid()) return;
      batch.forEach((tab,j)=>{
        if (pieces[j]===null || !state.tabs.some(t=>t.id===tab.id && t.url===tab.url && !t.sleeping && !t.loading)) return;
        searched++;
        const excerpt=matchExcerpt(pieces[j],phrase);
        if (!excerpt) return;
        const row=button(tab.alias||tab.title||tab.url,()=>visit(tab,phrase),"bookmark-link");
        const detail=element("small");
        detail.append(excerpt.before,element("mark",excerpt.match),excerpt.after);
        row.append(element("small",new URL(tab.url).host),detail);
        results.append(row);
      });
    }
    if (!valid()) return;
    status.textContent=results.childElementCount+" matching · "+searched+" searched"+
      (state.tabs.length>searched?" · "+(state.tabs.length-searched)+" skipped":"");
  }
  const submit=button("Search loaded pages",run,"secondary");
  query.oninput=()=>{generation++;results.replaceChildren();status.textContent="Press Enter to search.";};
  query.onkeydown=e=>{if (e.key==="Enter"&&!e.isComposing){e.preventDefault();run();}};
  body.append(query,submit,status,results);
  query.focus();
  if (query.value) run();
}
