const {webURL}=require("../shared/navigation.cjs");
function shortcut(input) {
  if (input.type!=="keyDown") return "";
  const key=String(input.key||"").toLowerCase();
  if(input.alt&&!input.control&&!input.meta&&!input.shift) {
    if(["arrowleft","left"].includes(key))return "back";
    if(["arrowright","right"].includes(key))return "forward";
  }
  if((input.control||input.meta)&&!input.alt&&!input.shift&&key==="h")return "history";
  if((input.control||input.meta)&&!input.alt&&input.shift&&key==="j")return "downloads";
  return "";
}
function recentHistory(privateMode,now=Date.now) {
  let entries=[];
  const normalize=title=>String(title||"").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,"").slice(0,180);
  return {
    visit(raw,title) {
      if(privateMode||typeof raw!=="string"||raw.length>4096)return;
      const url=webURL(raw);if(!url)return;
      entries=entries.filter(x=>x.url!==url);
      entries.unshift({url,title:normalize(title)||new URL(url).hostname,visited:now()});
      if(entries.length>250)entries.length=250;
    },
    title(raw,title) {
      if(privateMode)return;
      const entry=entries.find(x=>x.url===raw);
      if(entry&&normalize(title))entry.title=normalize(title);
    },
    list(){return privateMode?[]:entries.map(x=>({...x}));},
    clear(){entries=[];}
  };
}
// A native page becomes visible only after the trusted browser shell confirms
// it has rendered the matching address and selected pane(s).
function viewIdentity(tabs,active,panes) {
  const visible=new Set([active,...panes]);
  return JSON.stringify([active,panes,tabs.filter(t=>visible.has(t.id)).map(t=>[t.id,t.url||"",t.navigationGeneration||0])]);
}
module.exports={shortcut,recentHistory,viewIdentity};
