const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const wait = ms => new Promise(r=>setTimeout(r,ms));
async function until(fn, timeout=30000) {
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline) { if(await fn()) return; await wait(250); }
  throw Error("Timeout waiting for local model UI");
}
module.exports = async ({app,win,createWindow})=>{
  const shell = code => win.webContents.executeJavaScript(code);
  await until(async()=> (await win.loomAction("init")).tabs.length === 1);
  assert.match((await win.loomAction("ai-local-install", "not-confirmed")).error,/Explicit/);
  const privateWindow = createWindow(true);
  for (const name of ["ai-local-status","ai-local-install","ai-local-select","ask"]) {
    assert.match((await privateWindow.loomAction(name,"download")).error,/disabled/);
  }
  privateWindow.close();
  await shell("aiSettings()");
  const button = (label) => "Array.from(document.querySelectorAll('button')).find(b => b.textContent === "+JSON.stringify(label)+")";
  await until(async()=>shell("!!("+button("Download built-in local model")+" || "+button("Use built-in local model")+")"));
  if (await shell("!!"+button("Download built-in local model"))) {
    await shell(button("Download built-in local model")+".click(); true");
    await until(async()=>shell("!!"+button("Use built-in local model")), 18*60*1000);
  }
  await shell(button("Use built-in local model")+".click(); true");
  await until(async()=>(await win.loomAction("ai-status")).provider==="local");
  assert.equal((await win.loomAction("ai-local-status")).running,false);
  await shell("openAI()");
  await shell("askQuestion('What is 2 + 2? Reply with only the number.')");
  const output=await shell("document.querySelector('.ai-message.assistant')?.textContent");
  assert.match(output,/\b4\b/);
  console.log("Actual local Ask UI response: "+output);
  app.quit();
};
