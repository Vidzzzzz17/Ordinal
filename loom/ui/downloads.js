function downloadBytes(n){
  if(!Number.isFinite(n)||n<0)return "—";
  for(const [factor,unit] of [[1073741824,"GB"],[1048576,"MB"],[1024,"KB"]])if(n>=factor)return (n/factor).toFixed(1)+" "+unit;
  return n+" B";
}
let downloadRefresh=null;
function downloadsPanel(){
  if(!window.loom||state.privateMode)return;
  const body=modal("Downloads");
  const status=element("p","Downloads stay in this window. Ordinal never opens downloaded files automatically.");
  const list=element("div","","quick-sensitive downloads-list");list.id="downloads-list";
  const clear=button("Clear completed records",async()=>{
    try{const r=await call("downloads-clear");if(r?.error)status.textContent=r.error;else await refresh();}
    catch{status.textContent="Could not clear finished records.";}
  },"side-link","x");
  clear.id="downloads-clear-finished";
  body.append(status,list,clear);
  let busy=false,pending=false,old="";
  async function refresh(){
    if(!list.isConnected||$("modal-backdrop").hidden||state.privateMode)return;
    if(busy){pending=true;return;}
    busy=true;
    try{
      const r=await call("downloads-list");
      if(!list.isConnected||$("modal-backdrop").hidden)return;
      if(r?.error){status.textContent=r.error;return;}
      const rows=r.items||[];
      const key=JSON.stringify(rows);if(key===old)return;
      // Keep keyboard focus on the same explicit action across transfer updates.
      const focus=list.contains(document.activeElement)?document.activeElement.dataset.downloadAction:null;
      list.replaceChildren();
      if(!rows.length)list.append(element("p","No downloads in this window yet."));
      for(const row of rows){
        const card=element("div","","download-card");
        const heading=element("div","","download-heading");
        heading.append(element("strong",row.name),element("small",row.host||"Local source"));
        const metric=element("small",downloadBytes(row.received)+(row.total?" / "+downloadBytes(row.total):""));
        const active=!["completed","cancelled","interrupted"].includes(row.status);
        const label=row.status==="completed"?"Complete":row.status==="cancelled"?"Cancelled":row.status.startsWith("interrupted")?"Interrupted":row.paused?"Paused":"Downloading";
        card.append(heading,element("span",label,"download-status"),metric);
        if(active){
          const progress=element("progress");progress.max=row.total||1;
          if(row.total)progress.value=Math.min(row.received,row.total);
          progress.setAttribute("aria-label",row.name+" progress");card.append(progress);
        }
        const actions=element("div","","transfer-actions");
        function add(label,action,ic){
          const b=button(label,async()=>{
            b.disabled=true;
            try{const result=await call(action==="reveal"?"download-reveal":"download-command",action==="reveal"?row.id:{id:row.id,action});if(result?.error)status.textContent=result.error;await refresh();}
            catch{status.textContent="Could not update that download.";}
            finally{b.disabled=false;}
          },"side-link",ic);b.dataset.downloadAction=row.id+":"+action;actions.append(b);
        }
        if(active){
          if(row.paused||row.status==="interrupted-recoverable"){if(row.resumable)add("Resume","resume","arrow-right");}
          else add("Pause","pause","minus");
          add("Cancel","cancel","x");
        }else if(row.canReveal)add("Show in folder","reveal","arrow-up-right");
        card.append(actions);list.append(card);
      }
      if(focus)[...list.querySelectorAll("button")].find(b=>b.dataset.downloadAction===focus)?.focus({preventScroll:true});
      old=key;status.textContent="Files are saved only through Chromium’s normal download flow. Clearing records does not delete files. Resuming may restart the transfer if the server cannot resume.";
    }catch(error){console.error("Download panel rendering failed",error);if(list.isConnected)status.textContent="Could not read downloads. Try reopening the panel.";}
    finally{busy=false;if(pending){pending=false;void refresh();}}
  }
  downloadRefresh=refresh;void refresh();
}
