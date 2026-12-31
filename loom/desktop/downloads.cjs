// Per-window, in-memory download ledger. No path from the renderer is accepted,
// no automatic file opening, and file bytes remain managed by Chromium.
const {randomUUID} = require("node:crypto");
const path = require("node:path");
const MAX=60;
const terminal=new Set(["completed","cancelled","interrupted"]);
const safeLabel=value=>String(value||"").replace(/[\p{C}]/gu,"").slice(0,180);
function bytes(value){return Number.isSafeInteger(value)&&value>=0?value:0;}
function downloadLedger(privateMode,notify=()=>{}){
  const rows=new Map();
  let timer=null,closed=false;
  function change(){
    if(closed||timer)return;
    timer=setTimeout(()=>{timer=null;if(!closed)notify();},200);
    timer.unref?.();
  }
  function snapshot(row){
    const item=row.item;
    if(item){
      try{
        row.received=bytes(item.getReceivedBytes());row.total=bytes(item.getTotalBytes());
        row.name=safeLabel(item.getFilename())||row.name;
        row.paused=item.isPaused();row.resumable=item.canResume();
      }catch{}
    }
    const {id,name,host,received,total,status,paused,resumable}=row;
    return {id,name,host,received,total,status,paused,resumable,canReveal:status==="completed"&&!!row.savedPath};
  }
  function track(item){
    if(privateMode||closed)return false;
    if(rows.size>=MAX){
      const old=[...rows.values()].find(r=>terminal.has(r.status));
      if(!old)return false;
      rows.delete(old.id);
    }
    let host="";try{host=new URL(item.getOrigin?.()||item.getURL()).hostname.slice(0,180);}catch{}
    const row={id:randomUUID(),name:safeLabel(item.getFilename())||"Download",host,received:0,total:0,status:"progressing",paused:false,resumable:false,item,savedPath:""};
    rows.set(row.id,row);snapshot(row);
    item.on("updated",(_,state)=>{
      if(!row.item||closed)return;
      row.status=state==="interrupted"?"interrupted-recoverable":"progressing";
      snapshot(row);change();
    });
    item.once("done",(_,state)=>{
      snapshot(row);
      row.status=terminal.has(state)?state:"interrupted";
      if(row.status==="completed")try{const p=item.getSavePath();if(path.isAbsolute(p)){row.savedPath=p;row.name=safeLabel(path.basename(p))||row.name;}}catch{}
      row.item=null;row.paused=false;row.resumable=false;change();
    });
    change();return true;
  }
  function list(){return privateMode?[]:[...rows.values()].reverse().map(snapshot);}
  function summary(){const all=list();return {active:all.filter(r=>!terminal.has(r.status)).length,finished:all.filter(r=>terminal.has(r.status)).length};}
  function command(id,action){
    const row=rows.get(id);
    if(privateMode||!row||!row.item||terminal.has(row.status))return {error:"That download is no longer active."};
    try{
      if(action==="cancel")row.item.cancel();
      else if(action==="pause"&&!row.paused)row.item.pause();
      else if(action==="resume"&&row.item.canResume())row.item.resume();
      else return {error:"That download action is unavailable."};
      change();return {ok:true};
    }catch{return {error:"The download changed. Refresh the list."};}
  }
  function reveal(id){
    const row=rows.get(id);
    return !privateMode&&row?.status==="completed"?row.savedPath:"";
  }
  function clearFinished(){
    if(privateMode)return {error:"Downloads are unavailable in private browsing."};
    for(const [id,row] of rows)if(terminal.has(row.status))rows.delete(id);
    change();return {ok:true};
  }
  function dispose(){closed=true;clearTimeout(timer);rows.clear();}
  return {track,list,summary,command,reveal,clearFinished,dispose};
}
module.exports={downloadLedger};
