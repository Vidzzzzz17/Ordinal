const assert=require("node:assert/strict");
const http=require("node:http");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(check){
  for(let i=0;i<1000;i++){const result=await check();if(result)return result;await wait(10);}
  throw Error("Timed out: "+check.toString());
}
const summary=a=>{
  const v=[...a].sort((x,y)=>x-y);
  return {median:(v[9]+v[10])/2,p95:v[18],n:v.length};
};
module.exports=async({app,win,createWindow})=>{
  const init=w=>w.loomAction("init");
  await until(async()=>(await init(win)).tabs.length===1);
  console.log("HOME_MS="+(Date.now()-Number(process.env.ORDINAL_STARTED)));
  if(!process.env.ORDINAL_DETAIL){app.quit();return;}
  console.log("ENGINE",process.versions.electron,process.versions.chrome);
  const server=http.createServer((req,res)=>{
    res.writeHead(200,{"Content-Type":"text/html","Cache-Control":"no-store"});
    res.end("<title>Fixture</title><h1>Offline fixture</h1>"+"<p>Field notes</p>".repeat(100));
  });
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const base="http://127.0.0.1:"+server.address().port;
  const view=(w,url)=>w.contentView.children.find(v=>v.webContents&&!v.webContents.isDestroyed()&&v.webContents.getURL()===url&&v.getVisible()&&!v.webContents.isLoading()&&v.webContents.getTitle()==="Fixture");
  const pages=[],loads=[],flips=[];
  async function measure(label){
    await wait(1800);
    app.getAppMetrics();await wait(2000);
    const all=app.getAppMetrics(),sum=fn=>all.reduce((acc,m)=>acc+fn(m),0);
    console.log("ORDINAL_MEMORY",label,JSON.stringify({processes:all.length,workingSetMiB:sum(m=>m.memory.workingSetSize)/1024,privateMiB:sum(m=>m.memory.privateBytes||0)/1024,cpuPercent:sum(m=>m.cpu.percentCPUUsage)}));
  }
  for(let i=1;i<=30;i++){
    const url=base+"/"+i,t=performance.now();
    const {active:id}=await win.loomAction(i===1?"navigate":"new",url);
    await until(()=>view(win,url));
    if(i>10)loads.push(performance.now()-t);
    pages.push({url,id});
    if([1,10,30].includes(i))await measure(i);
  }
  for(const page of pages.slice(0,20)){
    const t=performance.now();
    await win.loomAction("select",page.id);
    await until(()=>view(win,page.url));
    flips.push(performance.now()-t);
  }
  console.log("ORDINAL_TIMING",JSON.stringify({loadMs:summary(loads),selectToVisibleFlagMs:summary(flips)}));
  const items=require("../ui/tab-tools.js").candidates(await init(win),"sleep").map(({id,url})=>({id,url}));
  assert.equal(items.length,29);
  await win.loomAction("maintain-tabs",{mode:"sleep",items});
  assert.equal((await init(win)).tabs.filter(t=>t.sleeping).length,29);
  await measure("29-asleep");
  const verify=async(w,page)=>{
    const prefs=page.webContents.getLastWebPreferences?.();
    if(prefs)assert.ok(prefs.sandbox&&prefs.contextIsolation&&!prefs.nodeIntegration);
    console.log("ORDINAL_PREFS",prefs?"sandboxed and isolated":"no runtime preference inspector");
    assert.equal(await page.webContents.executeJavaScript("typeof require==='undefined' && typeof window.loom==='undefined'"),true);
    const permissions=await page.webContents.executeJavaScript("Promise.all(['camera','microphone','geolocation','notifications'].map(async name=>[name,(await navigator.permissions.query({name})).state]))");
    console.log("ORDINAL_PERMISSIONS",w===win?"regular":"private",JSON.stringify(permissions));
    assert.ok(permissions.every(x=>x[1]!=="granted"));
  };
  const reg=view(win,pages[19].url);
  await verify(win,reg);
  const openPrivate=async()=>{
    const w=createWindow(true);
    await until(async()=>(await init(w)).tabs.length===1);
    await w.loomAction("navigate",base+"/private");
    const v=await until(()=>view(w,base+"/private"));
    assert.equal(v.webContents.session.getStoragePath(),null);
    return {w,v};
  };
  const a=await openPrivate();await verify(a.w,a.v);
  const read="document.cookie.includes('ordinalQA=1')||localStorage.getItem('ordinalQA')==='1'";
  await a.v.webContents.executeJavaScript("localStorage.setItem('ordinalQA','1');document.cookie='ordinalQA=1; path=/'");
  assert.equal(await a.v.webContents.executeJavaScript(read),true);
  assert.equal(await reg.webContents.executeJavaScript(read),false);
  a.w.close();await until(()=>a.w.isDestroyed());
  const b=await openPrivate();
  assert.equal(await b.v.webContents.executeJavaScript(read),false);
  assert.equal((await b.w.loomAction("history-list")).entries.length,0);
  console.log("ORDINAL_PRIVATE clean after closing and reopening; no regular crossover");
  b.w.close();server.close();app.quit();
};
