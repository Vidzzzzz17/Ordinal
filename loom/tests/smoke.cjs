const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn) {
  for (let i = 0; i < 150; i++) {
    if (await fn()) return;
    await wait(100);
  }
  throw new Error("Timed out waiting for browser state");
}
module.exports = async ({ app, win, createWindow }) => {
  const report = [];
  let aiBody, gpc, offline = true, backgroundVisits = 0, batchVisits = 0;
  let ads = 0,
    normal = 0;
  const server = http.createServer(async (req, res) => {
    if (req.url === "/ads/banner.js" || req.url === "/content.js") {
      if (req.url.startsWith("/ads/")) ads++;
      else normal++;
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Content-Type", "application/javascript");
      return res.end("void 0");
    }
    if (req.url === "/article" || req.url === "/partner" || req.url === "/background") {
      if (req.url === "/background") backgroundVisits++;
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Content-Type", "text/html");
      return res.end('<title>Field notes</title><article><h1>Field notes</h1><nav><p>Menu item</p></nav><p>First paragraph &lt;img src=x&gt;</p><h2>Flowers</h2><p>Spring</p></article>');
    }
    if(req.url==="/downloads-fixture"){
      res.setHeader("Content-Type","text/html");return res.end('<title>Downloads fixture</title><a id="download-file" href="/download-file" download>Download fixture</a><a id="slow-file" href="/slow-file" download>Slow fixture</a>');
    }
    if(req.url==="/download-file"){
      const payload=Buffer.from("Ordinal download fixture\n","utf8");
      res.writeHead(200,{"Content-Type":"application/octet-stream","Content-Disposition":"attachment; filename=ordinal-fixture.bin","Content-Length":payload.length});
      return res.end(payload);
    }
    if(req.url==="/slow-file"){
      res.writeHead(200,{"Content-Type":"application/octet-stream","Content-Disposition":"attachment; filename=ordinal-slow.bin","Content-Length":65536});
      res.write(Buffer.alloc(1024,7));let written=1024;
      const task=setInterval(()=>{if(written<65536){res.write(Buffer.alloc(1024,7));written+=1024;}if(written===65536){clearInterval(task);res.end();}},500);
      res.on("close",()=>clearInterval(task));return;
    }
    if (req.url === "/batch-second") batchVisits++;
    if (req.url === "/retry") {
      if (offline) return req.socket.destroy();
      res.setHeader("Content-Type", "text/html");
      return res.end("<title>Connection restored</title><p>Online again</p>");
    }
    if (req.url === "/shield") {
      gpc = req.headers["sec-gpc"];
      res.setHeader("Content-Type", "text/html");
      return res.end(
        '<title>Shield test</title><div class="adsbygoogle">ad</div><div class="ad-slot">ad</div><article>Story</article><script src="/ads/banner.js"></script><script src="/content.js"></script>',
      );
    }
    if (req.url === "/api/tags") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ models: [{ name: "fixture-model" }] }));
      return;
    }
    if (req.url === "/api/chat") {
      let body = "";
      for await (const chunk of req) body += chunk;
      aiBody = JSON.parse(body);
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ message: { content: "Fixture reply" } }));
      return;
    }
    res.setHeader("Content-Type", "text/html");
    res.end(
      '<title>Ordinal browser test</title><h1>A real website</h1><script src="https://doubleclick.net/loom-test.js"></script><a href="/second">Next</a>',
    );
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  await until(async () => (await win.loomAction("init")).tabs.length === 1);
  const baseBookmarks = (await win.loomAction("init")).bookmarks.length;
  const shell = (script) => win.webContents.executeJavaScript(script);
  // Capture the actual native shell on a clean fixture profile (never user data).
  const reviewDir=path.join(__dirname,"../ui-review");
  fs.mkdirSync(reviewDir,{recursive:true});
  const capture=async name=>{
    await shell("document.fonts.ready.then(()=>true)");
    await wait(150);
    fs.writeFileSync(path.join(reviewDir,name+".png"),(await win.webContents.capturePage()).toPNG());
  };
  await until(()=>shell("$('home-engine-name').textContent==='DuckDuckGo' && !$('home').hidden"));
  await capture("home-desktop");
  const initialSize=win.getSize();
  win.setSize(920,580);
  await until(()=>shell("innerWidth<=940 && innerWidth>=900"));
  assert.equal(await shell("(()=>{const r=$('search-form').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=56&&r.bottom<innerHeight})()"),true);
  assert.equal(await shell("document.documentElement.scrollWidth<=innerWidth"),true);
  assert.equal(await shell("(()=>{const row=$('tabs').querySelector('.tab').getBoundingClientRect();const rail=document.querySelector('.side-scroll').getBoundingClientRect();return row.bottom<=rail.bottom&&row.top>=rail.top})()"),true);
  await capture("home-compact");
  win.setSize(...initialSize);
  await shell("$('settings').click()");
  assert.equal(await shell("document.querySelector('.main').inert && $('sidebar').inert && $('modal-title').textContent==='Settings'"),true);
  await capture("settings");
  await shell("[...$('modal-body').querySelectorAll('button')].find(b=>b.textContent.trim()==='Keyboard shortcuts').click()");
  assert.equal(await shell("$('modal-title').textContent==='Keyboard shortcuts' && $('modal-body').innerText.includes('Ctrl H')"),true);
  await shell("closeModal()");
  assert.equal(await shell("!document.querySelector('.main').inert && !$('sidebar').inert"),true);
  await shell("$('home-tabs').click()");
  assert.equal(await shell("$('modal-title').textContent"),"Tab switcher");
  await shell("closeModal();$('tab-filter-toggle').click();$('tab-filter-input').value='impossible title';$('tab-filter-input').dispatchEvent(new Event('input'))");
  assert.equal(await shell("$('tab-filter-status').textContent==='0 of 1 tabs' && $('tabs').querySelectorAll('.tab').length===0 && state.tabs.length===1"),true);
  await shell("$('tab-filter-input').value='new tab';$('tab-filter-input').dispatchEvent(new Event('input'));");
  assert.equal(await shell("$('tabs').querySelectorAll('.tab').length"),1);
  await shell("$('tab-filter-close').click()");
  assert.equal(await shell("$('tab-filter').hidden && $('tabs').querySelectorAll('.tab').length===1"),true);
  report.push("Refined native home/compact layouts, modal focus isolation, settings, shortcut guide, and live sidebar filtering pass.");
  // Use the actual Settings entry and native bridge, with no external query traffic.
  assert.equal((await win.loomAction("search-status")).provider,"duckduckgo");
  await shell("settings();[...$('modal-body').querySelectorAll('button')].find(b=>b.textContent.trim()==='Search provider').click()");
  await until(()=>shell("!!$('search-provider-choice')"));
  assert.equal(await shell("[...$('search-provider-choice').options].filter(o=>o.value!=='substrate').length"),7);
  await shell("$('search-provider-choice').value='google';$('search-provider-choice').dispatchEvent(new Event('change'));true");
  await until(async()=>(await win.loomAction("search-status")).provider==="google");
  await until(()=>shell("$('address').placeholder.includes('Google')"));
  assert.equal(JSON.parse(fs.readFileSync(path.join(app.getPath("userData"),"search-provider.json"),"utf8")).provider,"google");
  const privateSearch=createWindow(true);
  await until(async()=>(await privateSearch.loomAction("init")).tabs.length===1);
  assert.equal((await privateSearch.loomAction("search-status")).provider,"google");
  assert.equal((await privateSearch.loomAction("search-provider","brave")).provider,"brave");
  assert.equal((await win.loomAction("search-status")).provider,"google");
  assert.equal(JSON.parse(fs.readFileSync(path.join(app.getPath("userData"),"search-provider.json"),"utf8")).provider,"google");
  privateSearch.close();
  assert.ok((await win.loomAction("search-provider","invalid")).error);
  // A dead loopback proxy ensures the native search URL is never sent to the web in CI.
  const browsing=require("electron").session.fromPartition("persist:loom");
  await browsing.setProxy({mode:"fixed_servers",proxyRules:"http://127.0.0.1:1"});
  try {
    await shell("closeModal();$('search').value='ordinal test';$('search').focus();true");
    win.webContents.focus();
    win.webContents.sendInputEvent({type:"keyDown",keyCode:"Enter"});
    await until(async()=>(await win.loomAction("init")).tabs[0].url==="https://www.google.com/search?q=ordinal%20test");
    const original=(await win.loomAction("init")).active;
    await shell("searchOnce();$('once-query').value='one time & café';$('once-engine').value='bing';$('once-submit').click()");
    await until(async()=>(await win.loomAction("init")).tabs.some(t=>t.url==="https://www.bing.com/search?q=one%20time%20%26%20caf%C3%A9"));
    const once=(await win.loomAction("init")).active;
    assert.equal((await win.loomAction("search-status")).provider,"google");
    await win.loomAction("closeTab",once);
    assert.equal((await win.loomAction("init")).active,original);
    await win.loomAction("search-provider","brave");
    await win.loomAction("navigate","second test");
    assert.equal((await win.loomAction("init")).tabs[0].url,"https://search.brave.com/search?q=second%20test");
    assert.ok((await win.loomAction("navigate","https://user:password@example.com")).error);
  } finally {
    await win.loomAction("stop");
    const current=(await win.loomAction("init")).active;
    await win.loomAction("closeTab",current);
    await browsing.setProxy({mode:"direct"});
    await browsing.closeAllConnections();
    await win.loomAction("search-provider","duckduckgo");
    await until(async()=>(await win.loomAction("init")).tabs.length===1);
  }
  report.push("Seven selectable search engines, native URL routing and session-only private selection pass.");
  await win.loomAction("blocking", { site: "", mode: "standard" });
  const fixture = "http://127.0.0.1:" + server.address().port + "/shield";
  await win.loomAction("new", fixture);
  const testTab = (await win.loomAction("init")).active;
  const page = win.contentView.children.find(
    (v) => v.webContents && v.webContents !== win.webContents,
  ).webContents;
  const loaded = async (n) =>
    until(async () => normal >= n && !page.isLoading());
  const visible = (selector) =>
    page.executeJavaScript(
      "getComputedStyle(document.querySelector(" +
        JSON.stringify(selector) +
        ")).display !== 'none'",
    );
  const choose = async (mode, n) => {
    await shell("$('shield').click()");
    await shell(
      "document.querySelector('.shield-modes input[value=" +
        mode +
        "]').click();$('apply-mode').click()",
    );
    await loaded(n);
  };
  await loaded(1);
  // The native load may finish before its coalesced shell snapshot arrives.
  // Wait for the user-visible active page to become ready before exercising Find.
  await until(()=>shell("activeTab()?.url==="+JSON.stringify(fixture)+" && !activeTab().loading && !activeTab().error && $('modal-backdrop').hidden"));
  await until(()=>win.contentView.children.some(v=>v.webContents===page&&v.getVisible()));
  assert.equal(gpc, "1");
  await shell("shortcut('f')");
  assert.equal(await shell("!$('find-form').hidden && $('find-text')===document.activeElement"),true);
  await shell("$('find-text').value = 'Story'; findMatch(false)");
  await until(() => shell("$('find-count').textContent === '1 / 1'"));
  await shell("closeFind()");
  assert.equal(await shell("$('address-form').hidden"), false);
  assert.equal((await win.loomAction("zoom", 1)).percent, 110);
  assert.equal((await win.loomAction("zoom", 0)).percent, 100);
  report.push("Global Privacy Control, find in page and zoom pass.");
  await win.loomAction("blocking", { site: "127.0.0.1", mode: "default" });
  await loaded(2);
  assert.equal(await visible(".adsbygoogle"), false);
  assert.equal(await visible(".ad-slot"), true);
  const baseline = ads;
  await choose("aggressive", 3);
  assert.equal(ads, baseline);
  assert.equal(await visible(".ad-slot"), false);
  assert.equal(await visible("article"), true);
  const strict = (await win.loomAction("init")).protection;
  assert.deepEqual(strict.domains, [["127.0.0.1", 1]]);
  assert.equal(strict.hits, 1);
  await shell("$('shield').click()");
  assert.equal(
    await shell("$('protection-total').textContent"),
    "1 blocked on this page",
  );
  assert.match(await shell("$('blocked-domains').textContent"), /127\.0\.0\.1/);
  await shell("$('modal-close').click()");
  const isolated = createWindow(true);
  await until(
    async () => (await isolated.loomAction("init")).tabs.length === 1,
  );
  await isolated.loomAction("navigate", fixture);
  await until(
    async () =>
      normal >= 4 && !(await isolated.loomAction("init")).tabs[0].loading,
  );
  assert.equal((await isolated.loomAction("init")).protection.mode, "standard");
  await isolated.loomAction("blocking", { site: "127.0.0.1", mode: "off" });
  await until(() => normal >= 5);
  assert.equal((await win.loomAction("init")).protection.mode, "aggressive");
  isolated.close();
  await choose("off", 6);
  assert.equal(ads, baseline + 3);
  assert.equal(await visible(".adsbygoogle"), true);
  assert.equal((await win.loomAction("init")).protection.hits, 0);
  await choose("default", 7);
  assert.equal((await win.loomAction("init")).protection.overridden, false);
  const retryURL = new URL("/retry", fixture).href;
  await win.loomAction("navigate", retryURL);
  await until(() => shell("!$('page-error').hidden"));
  assert.equal(page.getURL() === retryURL || (await win.loomAction("init")).tabs.at(-1).url === retryURL, true);
  offline = false;
  await shell("$('retry-page').click()");
  await until(async () => page.getTitle() === "Connection restored" && !page.isLoading());
  assert.equal(await shell("$('page-error').hidden"), true);
  report.push("Failed navigation shows a retry that reopens the same address.");
  await win.loomAction("closeTab", testTab);
  report.push(
    "Shield modes, live counts, same-site filtering, cosmetic hiding, reset and private isolation pass.",
  );
  assert.equal(await shell("document.title"), "Ordinal");
  for (const art of ["garden", "tide", "reef"]) {
    await shell(
      "$('appearance').click(); document.querySelector('button[data-art=" +
        art +
        "]').click()",
    );
    assert.equal(await shell("localStorage.getItem('ordinal-art')"), art);
    assert.ok(
      await shell(
        "getComputedStyle($('home'),'::before').backgroundImage.includes('" +
          art +
          ".png')",
      ),
    );
  }
  await shell(
    "$('pip').click();Promise.all([...document.querySelectorAll('.companions img')].map(image=>image.decode()))",
  );
  assert.equal(
    await shell("document.querySelectorAll('.companions img').length"),
    3,
  );
  await shell("closeModal()");
  report.push(
    "All three paintings persist and the companion illustrations load.",
  );
  await shell(
    "$('appearance').click(); document.querySelector('button[data-art=orchard]').click()",
  );
  assert.equal(await shell("document.body.dataset.art"), "orchard");
  await shell(
    "$('appearance').click(); document.querySelector('button[data-art=meadow]').click()",
  );
  report.push("New tab wallpaper picker updates the Ordinal shell.");
  await win.loomAction(
    "navigate",
    `http://127.0.0.1:${server.address().port}/`,
  );
  await until(async () => {
    const s = await win.loomAction("init");
    return (
      s.tabs[0].title === "Ordinal browser test" &&
      !s.tabs[0].loading &&
      s.count > 0
    );
  });
  report.push(
    "Real website loads in a native tab; tracking request blocked before network.",
  );
  const content = win.contentView.children.find(
    (v) => v.webContents && v.webContents !== win.webContents,
  );
  await shell("$('collapse').click()");
  await until(() => content.getBounds().x === 8);
  await shell("$('expand').click()");
  await until(() => content.getBounds().x === 232);
  assert.equal(content.getBounds().y, 56);
  await shell("$('settings').click()");
  await until(() => !content.getVisible());
  await shell("$('modal-close').click()");
  await until(() => content.getVisible());
  report.push("Native page resizes with the sidebar and yields to settings.");
  assert.equal(
    await content.webContents.executeJavaScript("typeof require"),
    "undefined",
  );
  assert.equal(
    await content.webContents.executeJavaScript("typeof window.loom"),
    "undefined",
  );
  report.push(
    "Remote page has no Node.js access or Ordinal privileged bridge.",
  );
  await win.loomAction("bookmark");
  assert.equal(
    (await win.loomAction("init")).bookmarks.length,
    baseBookmarks + 1,
  );
  await until(() => shell("state.bookmarks.length > 0"));
  await shell("call('navigate','@saved');document.querySelector('.bookmark-results .list-action').click()");
  await shell("document.querySelector('#modal-body input').value='Ordinal field notes';document.querySelector('#modal-body .secondary').click()");
  await until(() => shell("state.bookmarks.some(b=>b.title==='Ordinal field notes') && $('modal-title').textContent==='Bookmarks'"));
  await shell("call('navigate','@saved field notes')");
  assert.equal(await shell("document.querySelectorAll('.bookmark-results .bookmark-link').length"), 1);
  await shell("editShortcut(0);document.querySelector('#modal-body input').value='Notes';document.querySelector('#modal-body input[type=url]').value='example.org/notes';document.querySelector('#modal-body .secondary').click()");
  assert.equal(await shell("document.querySelector('.pins button').dataset.url"), "https://example.org/notes");
  await shell("closeModal();call('navigate','@tabs 127.0.0.1')");
  assert.equal(await shell("document.querySelector('#modal-body input').value"), "127.0.0.1");
  await shell("closeModal()");
  report.push("Local address commands, bookmark renaming and shortcut editing passed.");
  await win.loomAction("ai-config", {
    endpoint: `http://127.0.0.1:${server.address().port}`,
    model: "fixture-model",
  });
  assert.equal((await win.loomAction("ai-status")).models[0], "fixture-model");
  assert.equal(
    (
      await win.loomAction("ask", {
        messages: [{ role: "user", content: "Explain" }],
        includePage: false,
      })
    ).text,
    "Fixture reply",
  );
  assert.equal(aiBody.messages.length, 2);
  await win.loomAction("ask", {
    messages: [{ role: "user", content: "Explain" }],
    includePage: true,
  });
  assert.match(aiBody.messages[1].content, /A real website/);
  report.push(
    "AI panel discovers models and sends page text only when explicitly attached.",
  );
  const originalId = (await win.loomAction("init")).active;
  await win.loomAction(
    "new",
    `http://127.0.0.1:${server.address().port}/compare`,
  );
  const secondId = (await win.loomAction("init")).active;
  await until(
    async () =>
      !(await win.loomAction("init")).tabs.find((t) => t.id === secondId)
        .loading,
  );
  await win.loomAction("ask", {
    messages: [{ role: "user", content: "Compare" }],
    includePage: false,
    contextTabIds: [originalId, secondId, "unknown-tab"],
  });
  assert.match(aiBody.messages[1].content, /\/compare/);
  assert.equal((aiBody.messages[1].content.match(/PAGE:/g) || []).length, 2);
  const fixtureExport = "# Arc data\n## Work\n- [Guide](" + fixture + ")";
  await shell(`(() => {
    const click = (name) => [...document.querySelectorAll('#modal-body button')]
      .find((node) => node.textContent.trim() === name).click();
    $('spaces').click();
    click('Import Arc links');
    document.querySelector('#modal-body textarea').value = ${JSON.stringify(fixtureExport)};
    click('Preview import');
  })()`);
  assert.match(await shell("$('modal-body').innerText"), /Work · 1 page/);
  assert.equal((await win.loomAction("init")).tabs.length, 2);
  await shell(`[...document.querySelectorAll('#modal-body button')]
    .find((node) => node.textContent.trim() === 'Save imported Spaces').click();
    closeModal();`);
  assert.equal(await shell("OrdinalSpaces.read(localStorage)[0].links[0].url"), fixture);
  assert.equal((await win.loomAction("init")).tabs.length, 2);
  await shell(`(() => {
    const click = (name) => [...document.querySelectorAll('#modal-body button')]
      .find((node) => node.textContent.trim() === name).click();
    $('spaces').click();
    document.querySelector('#modal-body .bookmark-link').click();
    click('Rename Space');
    document.querySelector('#modal-body input').value = 'Reference';
    click('Save name');
    click('Back to Spaces');
    click('Search saved pages');
    const field = document.querySelector('#modal-body input');
    field.value = 'guide';
    field.dispatchEvent(new Event('input'));
  })()`);
  assert.match(await shell("$('modal-body').innerText"), /Guide\s+Reference/);
  await shell("closeModal()");
  const folder = fs.mkdtempSync(path.join(app.getPath("temp"), "ordinal-spaces-"));
  const backupPath = path.join(folder, "Ordinal Spaces.md");
  const { dialog } = require("electron");
  const originalSaveDialog = dialog.showSaveDialog;
  const originalOpenDialog = dialog.showOpenDialog;
  try {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: backupPath });
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [backupPath] });
    const exported = await shell("OrdinalSpaces.backupMarkdown(OrdinalSpaces.read(localStorage))");
    assert.equal((await win.loomAction("spaces-save", exported)).ok, true);
    assert.equal(fs.readFileSync(backupPath, "utf8"), exported);
    assert.equal((await win.loomAction("spaces-open")).text, exported);
    const decoded = await shell("OrdinalSpaces.arcMarkdown(" + JSON.stringify(exported) + ")");
    assert.deepEqual(decoded.groups, [{name:"Reference", links:[{title:"Guide",url:fixture}]}]);
    const transferPath = path.join(folder,"Bookmarks.html");
    fs.writeFileSync(transferPath,'<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><DT><H3>Course</H3><DL><DT><A HREF="https://example.org/book">Library</A><DT><A HREF="javascript:void(0)">Ignore</A></DL></DL>');
    dialog.showOpenDialog = async () => ({ canceled:false, filePaths:[transferPath] });
    await shell("migrationHome();document.querySelector('#modal-body .secondary').click()");
    await until(()=>shell("$('modal-title').textContent==='Review import'"));
    assert.equal(await shell("document.querySelectorAll('.transfer-rows input:checked').length"),1);
    await shell("document.querySelector('#modal-body .secondary').click()");
    await until(()=>shell("$('modal-title').textContent==='Import complete'"));
    const migrated = await win.loomAction("init");
    assert.equal(migrated.bookmarks.find(i=>i.url==="https://example.org/book").folder,"Course");
    assert.equal(migrated.tabs.length,2);
    assert.equal((await win.loomAction("bookmarks-import",migrated.bookmarks)).count,0);
    if (process.platform === "win32") {
      // Disposable fixture only: never discover or read the runner's real profile.
      const oldLocal = process.env.LOCALAPPDATA, oldRoaming = process.env.APPDATA;
      try {
        process.env.LOCALAPPDATA = path.join(folder,"LocalFixture");
        process.env.APPDATA = path.join(folder,"RoamingFixture");
        const sourceDir = path.join(process.env.LOCALAPPDATA,"Google","Chrome","User Data","Default");
        fs.mkdirSync(sourceDir,{recursive:true});
        const sourcePath = path.join(sourceDir,"Bookmarks");
        const source = JSON.stringify({roots:{bookmark_bar:{type:"folder",name:"Work",children:[
          {type:"url",url:"https://import.example/selected",name:"Selected"},
          {type:"url",url:"https://import.example/unchecked",name:"Unchecked"},
          {type:"url",url:"https://example.org/book",name:"Already saved"},
          {type:"url",url:"chrome://settings",name:"Unsupported"}
        ]}}});
        fs.writeFileSync(sourcePath,source);
        await shell("migrationHome();[...$('modal-body').querySelectorAll('button')].find(b=>b.textContent.trim()==='Find installed browsers').click()");
        await until(()=>shell("!!$('modal-body').querySelector('[aria-label=\"Browser profile to import\"]')"));
        assert.equal(await shell("document.querySelector('[aria-label=\"Browser profile to import\"]').options[0].text"),"Chrome · Default profile");
        assert.equal((await win.loomAction("init")).bookmarks.length,migrated.bookmarks.length);
        await shell("[...$('modal-body').querySelectorAll('button')].find(b=>b.textContent.trim()==='Preview bookmarks').click()");
        await until(()=>shell("$('modal-title').textContent==='Review import'"));
        assert.equal(await shell("document.querySelectorAll('.transfer-rows input:checked').length"),2);
        await shell("document.querySelectorAll('.transfer-rows input')[1].click()");
        await shell("[...$('modal-body').querySelectorAll('button')].find(b=>b.textContent.trim()==='Import bookmarks').click()");
        await until(()=>shell("$('modal-title').textContent==='Import complete'"));
        const current=await win.loomAction("init");
        assert.equal(current.bookmarks.find(b=>b.url==="https://import.example/selected").folder,"Work");
        assert.ok(!current.bookmarks.find(b=>b.url==="https://import.example/unchecked"));
        assert.equal(current.tabs.length,migrated.tabs.length);
        assert.equal(fs.readFileSync(sourcePath,"utf8"),source);
        report.push("Windows detected Chrome fixture, reviewed selection and imported only chosen bookmarks without modifying the original.");
      } finally {
        if(oldLocal===undefined) delete process.env.LOCALAPPDATA; else process.env.LOCALAPPDATA=oldLocal;
        if(oldRoaming===undefined) delete process.env.APPDATA; else process.env.APPDATA=oldRoaming;
      }
    }
    await until(()=>shell("state.bookmarks.some(b=>b.url==='https://example.org/book')"));
    const html = await shell("Migration.exportHTML(state.bookmarks)");
    dialog.showSaveDialog = async () => ({ canceled:false, filePath:transferPath });
    assert.ok((await win.loomAction("bookmarks-save",html)).ok);
    assert.ok(fs.readFileSync(transferPath,"utf8").includes("<H3>Course</H3>"));
    await shell("closeModal()");
    report.push("HTML bookmark file preview, safe import, duplicate handling and export passed.");
  } finally {
    dialog.showSaveDialog = originalSaveDialog;
    dialog.showOpenDialog = originalOpenDialog;
    fs.rmSync(folder, { recursive: true, force: true });
  }
  assert.equal((await win.loomAction("init")).tabs.length, 2);
  report.push("Rename, saved-page search, and local Markdown save/open round-trip pass.");
  const privateSpaces = createWindow(true);
  await until(() => privateSpaces.webContents.executeJavaScript("document.body.classList.contains('private')"));
  assert.equal(await privateSpaces.webContents.executeJavaScript("$('spaces').hidden"), true);
  assert.equal(await privateSpaces.webContents.executeJavaScript("OrdinalSpaces.read(localStorage).length"), 0);
  assert.match((await privateSpaces.loomAction("spaces-open")).error, /private browsing/);
  assert.ok((await privateSpaces.loomAction("bookmarks-import",[])).error);
  assert.ok((await privateSpaces.loomAction("bookmarks-open")).error);
  assert.ok((await privateSpaces.loomAction("bookmarks-profiles")).error);
  assert.ok((await privateSpaces.loomAction("bookmarks-profile-preview","test")).error);
  assert.equal(await privateSpaces.webContents.executeJavaScript("pageNotes();migrationHome();$('modal-backdrop').hidden"),true);
  assert.equal(await shell("OrdinalSpaces.read(localStorage).length"), 1);
  privateSpaces.close();

  const livePages = (await win.loomAction("init")).tabs.map(tab => tab.url);
  await shell(`(() => {
    const click = (name) => [...document.querySelectorAll('#modal-body button')]
      .find((node) => node.textContent.trim() === name).click();
    $('spaces').click();
    click('Save open tabs');
    const dest = document.querySelector('[aria-label="Save tabs to"]');
    dest.value = 'Reference';
    dest.dispatchEvent(new Event('change'));
    click('Select all pages');
    click('Save selected pages');
    click('Open saved pages');
  })()`);
  assert.equal(await shell("OrdinalSpaces.read(localStorage).length"), 1);
  assert.equal(await shell("OrdinalSpaces.read(localStorage)[0].links.length"), 3);
  assert.equal((await win.loomAction("init")).tabs.length, 2);
  assert.equal(await shell(`document.querySelector('#modal-body input[type=checkbox]').checked`), false);
  await shell(`(() => {
    for (const field of document.querySelectorAll('#modal-body input[type=checkbox]')) field.click();
    [...document.querySelectorAll('#modal-body button')].find(node => node.textContent.trim() === 'Open selected pages').click();
  })()`);
  await until(async () => (await win.loomAction("init")).tabs.length === 3);
  const restored = (await win.loomAction("init")).tabs;
  for (const href of livePages) assert.equal(restored.filter(tab => tab.url === href).length, 1);
  const restoredTab = restored.find(tab => tab.url === fixture);
  assert.ok(restoredTab);
  await win.loomAction("closeTab", restoredTab.id);
  await win.loomAction("select", secondId);
  await shell("localStorage.removeItem('ordinal-spaces-v1')");
  await until(()=>win.contentView.children.some(view=>view.webContents && view.webContents!==win.webContents && view.getVisible()));
  const focusedPage = win.contentView.children.find(view =>
    view.webContents && view.webContents !== win.webContents && view.getVisible());
  assert.ok(focusedPage);
  win.focus();
  focusedPage.webContents.focus();
  focusedPage.webContents.sendInputEvent({type: "keyDown", keyCode: "A", modifiers: ["control", "shift"]});
  await until(async () => await shell("$('modal-title').textContent") === "Tab Library");
  await shell("closeModal()");
  report.push("Updating a Space keeps existing links; restoring skips already-open tabs and waits for confirmation.");
  report.push("Arc import previews, saves local links without opening them, and is absent in private windows.");
  await shell(`openAI().then(() => {
    $('attach-tabs').click();
    document.querySelectorAll('#modal-body input[type="checkbox"]').forEach(input => input.click());
    document.querySelector('#modal-body .secondary').click();
    $('compare-tabs').click();
  })`);
  assert.equal(await shell("$('ai-attachments').children.length"), 2);
  assert.match(await shell("$('ai-question').value"), /compare/i);
  assert.equal(aiBody.messages.at(-1).content, "Compare");
  await shell("askQuestion($('ai-question').value)");
  assert.equal((aiBody.messages[1].content.match(/PAGE:/g) || []).length, 2);
  assert.equal(await shell("$('ai-attachments').children.length"), 0);
  await shell("askQuestion('Continue without reattaching')");
  assert.equal(aiBody.messages.some((message) => message.content.includes("PAGE:")), false);
  await shell("$('ai-reset').click(); closeAI()");
  report.push("Compare drafts without sending; submitted attachments are one-shot.");
  await shell("editNote(activeTab());document.querySelector('.note-editor').value='Read chapter seven';document.querySelector('#modal-body .secondary').click()");
  assert.match(await shell("$('modal-body').innerText"),/Read chapter seven/);
  await shell("closeModal();researchDesk(state.tabs.map(t=>t.id));document.querySelector('#modal-body .secondary').click()");
  assert.match(await shell("document.querySelector('.note-editor').value"),/Read chapter seven/);
  await shell("[...document.querySelectorAll('#modal-body button')].find(b=>b.textContent.trim()==='Build a decision table').click()");
  await until(()=>shell("$('ai-attachments').children.length===2"));
  assert.match(await shell("$('ai-question').value"),/tradeoffs/);
  assert.equal(await shell("aiMessages.length"),0);
  await shell("$('ai-question').value='';$('ai-reset').click();closeAI()");
  report.push("Source notes, two-tab research draft and review before sending passed.");
  await shell(
    "$('split').click();document.querySelector('#modal-body .bookmark-link').click()",
  );
  await until(() => content.getVisible() && content.getBounds().y === 94);
  assert.deepEqual((await win.loomAction("init")).panes, [
    secondId,
    originalId,
  ]);
  await shell("$('swap').click()");
  await until(() => content.getBounds().x === 232);
  assert.ok(content.getBounds().width < win.getContentSize()[0] / 2);
  const balancedWidth=content.getBounds().width;
  await shell("$('split-size').click()");
  await until(()=>content.getBounds().width>balancedWidth);
  await shell("$('split-size').click()");
  await until(()=>content.getBounds().width<balancedWidth);
  await shell("$('split-size').click()");
  await until(()=>content.getBounds().width===balancedWidth);
  report.push("All split sizes change the widths of the actual native panes.");
  await shell("$('pane-first').click()");
  await until(async () => (await win.loomAction("init")).active === originalId);
  await shell("$('unsplit').click()");
  await until(() => content.getBounds().y === 56);
  await shell(
    "shortcut('k');$('command-input').value='/compare';$('command-input').oninput();document.querySelector('.matches button').click()",
  );
  await until(async () => (await win.loomAction("init")).active === secondId);
  report.push(
    "Split, swap, focus, exit and command search pass with two native websites.",
  );
  await win.webContents.executeJavaScript(
    "document.querySelector('#mode-ask').click()",
  );
  assert.equal(
    await win.webContents.executeJavaScript(
      "document.querySelector('#mode-ask').classList.contains('selected')",
    ),
    true,
  );
  await win.webContents.executeJavaScript(
    "openAI().then(()=>askQuestion('Test the AI panel'))",
  );
  assert.match(
    await win.webContents.executeJavaScript(
      "document.querySelector('#ai-messages').innerText",
    ),
    /Fixture reply/,
  );
  await win.webContents.executeJavaScript("closeAI()");
  await shell(
    "prompts();document.querySelector('#modal-body .secondary').click();document.querySelector('#modal-body input').value='Test';document.querySelector('#modal-body textarea').value='A reusable draft';document.querySelector('#modal-body .secondary').click();document.querySelector('.prompt-row:last-of-type button').click()",
  );
  assert.equal(await shell("$('ai-question').value"), "A reusable draft");
  await shell(
    "closeAI(); localStorage.removeItem('ordinal-prompts');document.querySelector('.tab.active button').click()",
  );
  await until(async () => (await win.loomAction("init")).tabs.length === 1);
  await until(()=>shell("closedTabs[0]?.url.endsWith('/compare')"));
  await shell("shortcut('reopen')");
  await until(async () =>
    (await win.loomAction("init")).tabs.some(
      (t) => t.url.endsWith("/compare") && !t.loading,
    ),
  );
  await win.loomAction("closeTab", (await win.loomAction("init")).active);
  report.push(
    "Saved prompt creates an unsent draft and a closed page reopens.",
  );
  await win.loomAction("select", originalId);
  report.push(
    "Selected-tab comparison and the redesigned AI interface pass end to end.",
  );
  await content.webContents.session.cookies.set({
    url: "https://example.org",
    name: "loom-test",
    value: "normal",
  });
  const priv = createWindow(true);
  await until(async () => (await priv.loomAction("init")).tabs.length === 1);
  await priv.loomAction(
    "navigate",
    `http://127.0.0.1:${server.address().port}/private`,
  );
  await until(async () => !(await priv.loomAction("init")).tabs[0].loading);
  const pv = priv.contentView.children.find(
    (v) => v.webContents && v.webContents !== priv.webContents,
  );
  assert.equal(
    (await pv.webContents.session.cookies.get({ name: "loom-test" })).length,
    0,
  );
  assert.equal(pv.webContents.session.isPersistent(), false);
  await priv.loomAction("bookmark");
  assert.equal((await priv.loomAction("init")).bookmarks.length, 0);
  assert.equal(await priv.webContents.executeJavaScript("closedTabs.length"),0);
  assert.equal((await priv.loomAction("restore-tabs",[{url:fixture}])).tabs.length,1);
  assert.equal(await priv.webContents.executeJavaScript("document.querySelector('.pins button').dataset.url"),"https://mail.google.com");
  await priv.webContents.executeJavaScript("call('navigate','@saved field notes')");
  assert.equal(await priv.webContents.executeJavaScript("$('modal-title').textContent"),"Private window");
  await priv.webContents.executeJavaScript("closeModal()");
  assert.match(
    (await priv.loomAction("ask", { messages: [] })).error,
    /disabled/,
  );
  report.push(
    "Private session uses separate nonpersistent storage and cannot save bookmarks.",
  );
  const regularSession = content.webContents.session;
  const first = (await win.loomAction("init")).active;
  await win.loomAction("new");
  assert.equal((await win.loomAction("init")).tabs.length, 2);
  await win.loomAction("select", first);
  await win.loomAction("closeTab", first);
  assert.equal((await win.loomAction("init")).tabs.length, 1);
  report.push("New, select, and close tab lifecycle passes.");
  await win.loomAction("blocking", { site: "", mode: "off" });
  assert.equal((await win.loomAction("init")).blockEnabled, false);
  await win.loomAction("blocking", { site: "", mode: "standard" });
  await win.loomAction("clear");
  assert.equal(
    (await regularSession.cookies.get({ name: "loom-test" })).length,
    0,
  );
  report.push("Blocker toggle and clearing cookies/cache pass.");
  assert.equal((await priv.loomAction("session-enable", true)).error.includes("storage"), true);
  assert.deepEqual((await priv.loomAction("session-preview")).tabs, []);
  assert.equal(await priv.webContents.executeJavaScript("localStorage.getItem('ordinal-reading-v1')"), null);
  const openPage = async (route, action = "new") => {
    const url = new URL(route, fixture).href;
    const id = (await win.loomAction(action, url)).active;
    await until(async () => {
      const view = win.contentView.children.find(v => v.webContents?.getURL() === url);
      return view && !view.webContents.isLoading() && view.webContents.getTitle() === "Field notes";
    });
    return id;
  };
  const article = await openPage("/article", "navigate");
  await shell("showReader()");
  assert.equal(await shell("document.querySelector('.reader-text h1')?.textContent"), "Field notes");
  assert.equal(await shell("document.querySelector('.reader-text img')"), null);
  assert.equal(await shell("document.querySelector('.reader-text').innerText.includes('Menu item')"), false);
  await shell("document.querySelector('.reader-size:last-child').click()");
  assert.equal(await shell("document.querySelector('.reader-text').dataset.size"), "2");
  await shell("closeModal();shortcut('read-later')");
  assert.equal(await shell("document.querySelectorAll('.reading-row').length"), 1);
  await shell("document.querySelector('.reading-row .list-action').click();closeModal()");
  assert.equal(await shell("ReadingList.open(localStorage,false).list()[0].read"), true);
  assert.equal(await priv.webContents.executeJavaScript("showReadingList(activeTab());localStorage.getItem('ordinal-reading-v1')"), null);
  report.push("Reader displays text only, font controls work, and reading list stays out of private windows.");
  const partner = await openPage("/partner");
  await until(() => shell("state.active === " + JSON.stringify(partner)));
  await shell("document.querySelector('.tab.active .tab-options').click();[...document.querySelectorAll('#modal-body .side-link')].find(b=>b.textContent.trim()==='Pin tab').click()");
  await until(async () => (await win.loomAction("init")).tabs[0].id === partner);
  await win.loomAction("mute", article);
  const background = await openPage("/background");
  await until(()=>shell("state.active===" + JSON.stringify(background)));
  await shell("organizeTabs(state.active);document.querySelector('[aria-label=\"Custom tab name\"]').value='Later';document.querySelector('[aria-label=\"Group name\"]').value='Reading';document.querySelector('#modal-body .secondary').click()");
  await until(()=>shell("activeTab().alias==='Later' && activeTab().group==='Reading'"));
  await shell("document.querySelector('.group-toggle').click()");
  assert.equal(await shell("document.querySelectorAll('#tabs .tab').length"),2);
  await shell("document.querySelector('.group-toggle').click()");
  assert.equal(await shell("document.querySelectorAll('#tabs .tab').length"),3);
  report.push("Named vertical tab groups collapse and expand without closing pages.");
  await win.loomAction("select", article);
  await win.loomAction("split", partner);
  const enabled = await win.loomAction("session-enable", true);
  assert.ok(enabled.recovery?.enabled, enabled.error);
  assert.equal(enabled.tabs[0].id, partner);
  assert.ok(enabled.tabs.find(t => t.id === article).muted);
  const before = backgroundVisits;
  win.close();
  await until(() => win.isDestroyed());
  const next = createWindow();
  await until(async () => (await next.loomAction("init")).tabs.length === 1);
  const saved = await next.loomAction("session-preview");
  assert.equal(saved.tabs.length, 3);
  assert.equal(saved.tabs[0].pinned, true);
  assert.equal(saved.tabs[saved.active].muted, true);
  assert.equal(saved.panes.length, 2);
  next.webContents.on("console-message",(_,details)=>{
    if(details?.level==="error")console.error("Fixture shell:",details.message);
  });
  const nextShell = async expression => {
    try{return await next.webContents.executeJavaScript(expression);}
    catch(error){throw Error("Fixture shell expression failed: "+expression,{cause:error});}
  };
  await until(() => nextShell("!$('restore-window').hidden"));
  assert.equal(await nextShell("document.querySelector('.pins button').dataset.url"),"https://example.org/notes");
  await nextShell("call('navigate','@read Field notes')");
  assert.equal(await nextShell("document.querySelectorAll('.reading-row').length"),1);
  await nextShell("closeModal()");
  await nextShell("$('restore-window').click()");
  await until(() => nextShell("document.querySelectorAll('.session-review .page-identity').length === 3"));
  assert.equal(await nextShell("state.tabs.length"), 1);
  assert.equal(backgroundVisits, before);
  await nextShell("document.querySelector('#modal-body .secondary').click()");
  await until(async () => (await next.loomAction("init")).panes.length === 2);
  const recoveredState = await next.loomAction("init");
  assert.equal(recoveredState.panes.length, 2);
  const lazy = recoveredState.tabs.find(tab => tab.url.endsWith("/background"));
  assert.ok(lazy.sleeping && lazy.id !== background);
  assert.equal(lazy.alias,"Later");
  assert.equal(lazy.group,"Reading");
  assert.equal(backgroundVisits, before);
  await until(() => next.contentView.children.some(v => v.webContents?.getURL().endsWith("/article") && v.webContents.isAudioMuted()));
  // Wait for the actual restored shell to render the article before switching.
  // Direct native actions may finish before the coalesced renderer snapshot.
  await until(()=>nextShell("activeTab()?.url.endsWith('/article') && !activeTab().loading && state.panes.length===2"));
  assert.equal(await next.webContents.executeJavaScript("ReadingList.open(localStorage,false).list()[0].read"), true);
  await next.loomAction("select", lazy.id);
  await until(() => backgroundVisits > before);
  await until(()=>nextShell("state.tabs.length===3 && activeTab().url.endsWith('/background') && state.tabs.every(t=>!t.loading && !t.sleeping)"));
  assert.equal(await nextShell("(()=>{const original=$('tabs').firstChild;render({...state,revision:undefined,count:state.count+1});return original===$('tabs').firstChild;})()"),true);
  await nextShell("shortcut('jump')");
  await until(()=>nextShell("activeTab().url.endsWith('/article')"));
  await nextShell("shortcut('recent');document.querySelector('.switch-results .bookmark-link').click()");
  await until(()=>nextShell("activeTab().url.endsWith('/background')"));
  await nextShell("reviewTabs('sleep');document.querySelector('.transfer-rows input').click();document.querySelector('#modal-body .secondary').click()");
  await until(()=>nextShell("state.tabs.some(t=>t.sleeping && t.url.endsWith('/article')) && $('modal-backdrop').hidden"));
  assert.ok(!next.contentView.children.some(v=>v.webContents?.getURL().endsWith("/article")));
  const afterSleep = backgroundVisits;
  await nextShell("call('navigate','@find First paragraph')");
  await until(()=>nextShell("document.querySelectorAll('.text-matches mark').length===2"));
  assert.equal(backgroundVisits,afterSleep);
  await nextShell("document.querySelector('.text-matches .bookmark-link').click()");
  await until(()=>nextShell("!$('find-form').hidden && $('find-count').textContent==='1 / 1'"));
  await nextShell("closeFind();showRecent('sleeping');document.querySelector('.switch-results .bookmark-link').click()");
  await until(()=>nextShell("activeTab().url.endsWith('/article') && !activeTab().loading && !activeTab().sleeping && activeTab().muted"));
  await until(()=>next.contentView.children.some(v=>v.webContents?.getURL().endsWith("/article") && !v.webContents.isLoading()));
  const articleUrl = (await next.loomAction("init")).tabs.find(t=>t.url.endsWith("/article")).url;
  const extraId=(await next.loomAction("new",articleUrl)).active;
  await until(()=>nextShell("state.tabs.length===4 && activeTab().title==='Field notes' && !activeTab().loading"));
  await nextShell("reviewTabs('duplicates');document.querySelector('.transfer-rows input').click();document.querySelector('#modal-body .secondary').click()");
  await until(()=>nextShell("state.tabs.length===3 && closedTabs.length===1 && $('modal-backdrop').hidden"));
  assert.equal((await next.loomAction("init")).active,extraId);
  await nextShell("call('navigate','@closed article');document.querySelector('.switch-results .bookmark-link').click()");
  await until(()=>nextShell("state.tabs.length===4 && activeTab().muted && closedTabs.length===0"));
  await next.loomAction("closeTab",extraId);
  await until(()=>nextShell("closedTabs.length===1"));
  await nextShell("call('clear')");
  assert.equal(await nextShell("closedTabs.length"),0);
  console.log("Restored MRU, sleep and duplicate workflows validated.");
  report.push("Stable sidebar, recent switcher, native sleep and wake, cross-tab results, duplicate review and closed-tab restoration passed.");
  assert.equal((await next.loomAction("init")).recovery.enabled, false);
  assert.equal(fs.existsSync(path.join(app.getPath("userData"), "window-session.bin")), false);
  report.push("Windows session recovery restores split panes, pin and audio settings and loads background pages on demand.");
  const batchBase="http://127.0.0.1:"+server.address().port;
  const batchText=[batchBase+"/batch-first",batchBase+"/batch-second",batchBase+"/batch-second","javascript:alert(1)"].join("\n");
  await nextShell("linkBasket();$('batch-input').value="+JSON.stringify(batchText)+";$('batch-review').click()");
  assert.equal(await nextShell("document.querySelectorAll('#modal-body .transfer-rows input').length"),2);
  assert.equal(batchVisits,0);
  await nextShell("$('batch-open').click()");
  await until(()=>nextShell("activeTab().url.endsWith('/batch-first') && state.tabs.some(t=>t.url.endsWith('/batch-second')&&t.sleeping)"));
  assert.equal(batchVisits,0);
  await nextShell("call('select',state.tabs.find(t=>t.url.endsWith('/batch-second')).id)");
  await until(()=>batchVisits>0);
  report.push("One-time search preserves the default; reviewed batch links load lazily.");
  await next.loomAction("navigate",batchBase+"/shortcut-destination");
  await until(()=>nextShell("activeTab().url.endsWith('/shortcut-destination') && !activeTab().loading && activeTab().canBack"));
  const visiblePage=()=>next.contentView.children.find(v=>v.webContents&&v.webContents!==next.webContents&&v.getVisible());
  await until(()=>!!visiblePage());
  next.focus();visiblePage().webContents.focus();
  visiblePage().webContents.sendInputEvent({type:"keyDown",keyCode:"Left",modifiers:["alt"]});
  await until(()=>nextShell("activeTab().url.endsWith('/batch-second') && !activeTab().loading && activeTab().canForward"));
  await until(()=>!!visiblePage());
  visiblePage().webContents.focus();
  visiblePage().webContents.sendInputEvent({type:"keyDown",keyCode:"Right",modifiers:["alt"]});
  await until(()=>nextShell("activeTab().url.endsWith('/shortcut-destination') && !activeTab().loading"));
  await until(()=>!!visiblePage());
  visiblePage().webContents.focus();
  visiblePage().webContents.sendInputEvent({type:"keyDown",keyCode:"H",modifiers:["control"]});
  await until(()=>nextShell("$('modal-title').textContent==='History' && [...$('modal-body').querySelectorAll('small')].some(x=>x.textContent.endsWith('/shortcut-destination'))"));
  await nextShell("closeModal()");
  const firstBatch=(await next.loomAction("init")).tabs.find(t=>t.url.endsWith("/batch-first"));
  const oldIdentity=(await next.loomAction("init")).viewIdentity;
  // Direct native selection must hide the old surface before the new shell address is painted.
  const changed=await next.loomAction("select",firstBatch.id);
  assert.notEqual(changed.viewIdentity,oldIdentity);
  // Even a stale acknowledgement cannot expose content under an old address.
  await next.loomAction("view-ready",oldIdentity);
  await until(()=>nextShell("$('address').value.endsWith('/batch-first')"));
  await until(()=>visiblePage()?.webContents.getURL().endsWith("/batch-first"));
  assert.equal((await priv.loomAction("history-list")).entries.length,0);
  report.push("Native Alt+Left/Right and Ctrl+H, session-only history, and matched native view/address switching passed.");
  // New Arc-inspired reviewed link modes use actual native views or sleeping tabs.
  await until(()=>nextShell("!activeTab().loading && !activeTab().error"));
  const linkSource=(await next.loomAction("init")).tabs.find(t=>t.id===firstBatch.id);
  const source={sourceId:linkSource.id,sourceUrl:linkSource.url};
  const bgUrl=batchBase+"/background";
  const beforeNewBackground=backgroundVisits;
  await nextShell("openLinkReview();$('review-link-url').value="+JSON.stringify(bgUrl)+";[...$('modal-body').querySelectorAll('button')].find(b=>b.textContent==='Open in background').click()");
  await until(()=>nextShell("$('modal-backdrop').hidden && state.tabs.some(t=>t.url.endsWith('/background')&&t.sleeping)"));
  assert.equal(backgroundVisits,beforeNewBackground);
  const bg=(await next.loomAction("init")).tabs.filter(t=>t.url===bgUrl&&t.sleeping).at(-1);
  assert.ok(bg);
  await next.loomAction("select",bg.id);
  await until(()=>backgroundVisits>beforeNewBackground);
  await next.loomAction("select",firstBatch.id);
  await until(()=>nextShell("activeTab().url.endsWith('/batch-first') && !activeTab().loading"));
  const splitUrl=batchBase+"/split-link";
  const stale=await next.loomAction("open-reviewed-link",{...source,sourceUrl:"https://example.invalid/",url:splitUrl,mode:"split"});
  assert.ok(stale.error);
  await nextShell("openLinkReview();$('review-link-url').value="+JSON.stringify(splitUrl)+";document.querySelector('#modal-body .secondary').click()");
  await until(()=>nextShell("state.panes.length===2&&activeTab().url.endsWith('/split-link')&&!activeTab().loading"));
  await until(()=>next.contentView.children.filter(v=>v.webContents!==next.webContents&&v.getVisible()).length===2);
  assert.ok((await next.loomAction("init")).panes.includes(firstBatch.id));
  await next.loomAction("split","");
  await until(()=>nextShell("state.panes.length===0 && !activeTab().loading"));
  await until(()=>!!visiblePage());
  // Capture only the rendered native page, then copy the reviewed PNG in CI.
  await nextShell("capturePageReview()");
  await until(()=>nextShell("$('modal-title').textContent==='Capture visible page' && document.querySelector('.page-capture-preview')?.naturalWidth>0"));
  const token=await nextShell("captureReviewToken").catch(()=>null);
  await nextShell("$('capture-copy-button').click()");
  await until(()=>nextShell("$('modal-body').innerText.includes('Copied the reviewed image.')"));
  const pastedImages=await require("electron").clipboard.read();
  const pngItem=pastedImages.find(item=>item.types.includes("image/png"));
  assert.ok(pngItem,"Clipboard should contain the reviewed PNG");
  const pastedPng=Buffer.from(await (await pngItem.getType("image/png")).arrayBuffer());
  assert.equal(require("electron").nativeImage.createFromBuffer(pastedPng).isEmpty(),false);
  await nextShell("closeModal()");
  assert.ok((await next.loomAction("capture-copy",{token})).error);
  assert.ok((await priv.loomAction("capture-page",{id:"unknown",url:"https://example.org/"})).error);
  // Task Desk saves local work, including reviewed links, without navigation or model calls.
  const previousAI=aiBody;
  await nextShell("newWorkflow();$('workflow-title').value='Release review';$('workflow-steps').value='Review UI\\nCheck tests';document.querySelector('#modal-body input[type=checkbox]').click();$('workflow-create').click()");
  await until(()=>nextShell("$('modal-title').textContent==='Task Desk' && $('modal-body').innerText.includes('0 / 2 completed')"));
  await nextShell("document.querySelector('.workflow-step input').click()");
  await until(()=>nextShell("$('modal-body').innerText.includes('1 / 2 completed')"));
  assert.equal(await nextShell("Workflows.open(localStorage,false).list()[0].steps[0].done"),true);
  await nextShell("closeModal();prompts();$('skill-search').value='Study guide';$('skill-search').dispatchEvent(new Event('input'));");
  assert.equal(await nextShell("document.querySelectorAll('.prompt-row:not([hidden])').length"),1);
  await nextShell("document.querySelector('.prompt-row:not([hidden]) button').click()");
  await until(()=>nextShell("$('ai-question').value.includes('practice questions')"));
  assert.deepEqual(aiBody,previousAI);
  console.log("Existing native screenshot and task workflows validated.");
  report.push("Reviewed background and split links, native PNG capture/copy, local Task Desk and searchable skills drafts passed.");


  // Run the read-only evidence workflow on two explicitly selected live fixture pages.
  await nextShell("closeModal();$('ai-question').value='';clearAIContext()");
  const evidenceOne=(await next.loomAction("new",batchBase+"/article")).active;
  await until(()=>nextShell("activeTab().url.endsWith('/article') && !activeTab().loading"));
  const evidenceTwo=(await next.loomAction("new",batchBase+"/partner")).active;
  await until(()=>nextShell("activeTab().url.endsWith('/partner') && !activeTab().loading"));
  await nextShell("evidenceDesk();$('evidence-query').value='Flowers Spring';[...document.querySelectorAll('#modal-body .transfer-rows label')].forEach(row=>{row.querySelector('input').checked=row.innerText.includes('/article')||row.innerText.includes('/partner')});$('evidence-run').click()");
  await until(()=>nextShell("document.querySelectorAll('.evidence-quote').length>=2 && $('modal-body').innerText.includes('sources matched')"));
  assert.ok((await nextShell("document.querySelector('[aria-label=\"Evidence report\"]').value")).includes("Flowers"));
  assert.deepEqual(aiBody,previousAI);
  assert.equal((await next.loomAction("init")).active,evidenceTwo);
  await nextShell("closeModal()");
  assert.equal(await nextShell("document.querySelector('.evidence-results')===null"),true);
  console.log("Local evidence scan validated.");
  report.push("Local evidence scan on reviewed loaded sources, no navigation or model submission, passed.");

  await nextShell("$('desk').click();$('focus-25').click();$('desk').click();$('session-toggle').click()");
  assert.equal(await nextShell("deskTimer.status().paused"),true);
  await nextShell("$('session-stop').click();closeModal()");
  await nextShell("peekTab(state.tabs.find(t=>t.url.endsWith('/article')))");
  assert.ok(await nextShell("document.querySelector('.peek-copy').textContent.includes('Flowers')"));
  assert.equal(await nextShell("document.querySelector('.peek-copy img')===null"),true);
  await nextShell("buildBrief(state.tabs.find(t=>t.url.endsWith('/article')));$('brief-topic').value='Flowers';$('brief-read').click()");
  await until(()=>nextShell("document.querySelector('.desk-quote')?.innerText.includes('Flowers')"));
  assert.equal((await next.loomAction("init")).active,evidenceTwo);
  assert.deepEqual(aiBody,previousAI);
  await nextShell("closeModal()");
  assert.equal(await nextShell("!document.querySelector('.desk-results')"),true);
  assert.equal(await priv.webContents.executeJavaScript("document.getElementById('desk').hidden"),true);
  report.push("Focus, explicit Peek and local tab briefs passed without selecting a tab or sending model data.");

  // Genuine Chromium session and shell storage isolation for a new named profile.
  const {BrowserWindow}=require("electron");
  await nextShell("localStorage.setItem('profile-isolation-fixture','personal');$('profile-switch').click()");
  await until(()=>nextShell("document.querySelector('#profile-create')!==null"));
  await nextShell("$('profile-name').value='Studio';$('profile-create').click()");
  let studio;
  await until(async()=>{
    for(const candidate of BrowserWindow.getAllWindows()){
      if(candidate.isDestroyed()||candidate===next||candidate===priv||!candidate.loomAction)continue;
      const snap=await candidate.loomAction("init");
      if(snap.profile?.name==="Studio"&&snap.tabs.length){studio=candidate;return true;}
    }return false;
  });
  console.log("Created Studio profile fixture.");
  const profileId=(await studio.loomAction("init")).profile.id;
  const studioShell=async script=>{
    try{return await studio.webContents.executeJavaScript(script);}
    catch(error){throw Error("Studio fixture shell expression failed: "+script,{cause:error});}
  };
  assert.equal(await studioShell("localStorage.getItem('profile-isolation-fixture')"),null);
  assert.equal((await studio.loomAction("init")).bookmarks.length,0);
  assert.equal((await studio.loomAction("init")).searchProvider,"duckduckgo");
  const personalEngine=(await next.loomAction("init")).searchProvider;
  await studio.loomAction("search-provider",personalEngine==="brave"?"google":"brave");
  const studioEngine=(await studio.loomAction("init")).searchProvider;
  assert.notEqual(studioEngine,personalEngine);
  assert.equal((await next.loomAction("init")).searchProvider,personalEngine);
  await studio.loomAction("navigate",batchBase+"/partner");
  await until(()=>studioShell("activeTab().url.endsWith('/partner') && !activeTab().loading"));
  const studioPage=()=>studio.contentView.children.find(v=>v.webContents!==studio.webContents&&v.webContents.getURL().endsWith("/partner"));
  await until(()=>!!studioPage());
  await until(()=>next.contentView.children.some(v=>v.webContents!==next.webContents&&v.webContents.getURL().endsWith("/partner")&&v.getVisible()));
  const personalPage=next.contentView.children.find(v=>v.webContents!==next.webContents&&v.webContents.getURL().endsWith("/partner")&&v.getVisible());
  assert.ok(personalPage);
  console.log("Loaded both profile pages.");
  await personalPage.webContents.executeJavaScript("document.cookie='ordinalIdentity=personal; path=/'; localStorage.setItem('identity','personal')");
  assert.equal(await studioPage().webContents.executeJavaScript("localStorage.getItem('identity')"),null);
  assert.equal(await studioPage().webContents.executeJavaScript("document.cookie.includes('ordinalIdentity=personal')"),false);
  await studioPage().webContents.executeJavaScript("document.cookie='ordinalIdentity=studio; path=/; max-age=3600'; localStorage.setItem('identity','studio')");
  await studioShell("localStorage.setItem('profile-isolation-fixture','studio')");
  await studio.loomAction("bookmark");
  assert.equal((await studio.loomAction("init")).bookmarks.length,1);
  assert.equal(await personalPage.webContents.executeJavaScript("localStorage.getItem('identity')"),"personal");
  assert.equal(await personalPage.webContents.executeJavaScript("document.cookie.includes('ordinalIdentity=studio')"),false);
  assert.equal(createWindow(false,profileId),studio);
  assert.ok((await priv.loomAction("profiles-list")).error);
  assert.ok((await priv.loomAction("profile-create","No")).error);
  assert.ok((await studio.loomAction("profile-open","../escape")).error);
  await studioShell("profilePicker()");
  await until(()=>studioShell("!!$('profile-rename-name')"));
  await studioShell("$('profile-rename-name').value='Studio Research';$('profile-rename').click()");
  await until(()=>studioShell("state.profile?.name==='Studio Research'"));
  assert.equal((await studio.loomAction("init")).profile.id,profileId);
  studio.close();await until(()=>studio.isDestroyed());
  studio=createWindow(false,profileId);
  await until(async()=>(await studio.loomAction("init")).tabs.length===1);
  assert.equal((await studio.loomAction("init")).bookmarks.length,1);
  assert.equal((await studio.loomAction("init")).searchProvider,studioEngine);
  await until(()=>studioShell("state.profile?.name==='Studio Research'"));
  assert.equal(await studioShell("localStorage.getItem('profile-isolation-fixture')"),"studio");
  await studio.loomAction("navigate",batchBase+"/partner");
  await until(()=>studioShell("activeTab().url.endsWith('/partner')&&!activeTab().loading"));
  assert.equal(await studioPage().webContents.executeJavaScript("localStorage.getItem('identity')"),"studio");
  assert.equal(await studioPage().webContents.executeJavaScript("document.cookie.includes('ordinalIdentity=studio')"),true);
  await studio.loomAction("clear");
  assert.equal(await personalPage.webContents.executeJavaScript("localStorage.getItem('identity')"),"personal");
  assert.equal(await nextShell("localStorage.getItem('profile-isolation-fixture')"),"personal");
  studio.close();
  report.push("Separate named profile with real cookie, site storage, shell storage and bookmark persistence, engine isolation, private denial and scoped clearing passed.");

  // Real Chromium download with a fixture-controlled save path, then a live cancel.
  const downloadDir=fs.mkdtempSync(path.join(app.getPath("temp"),"ordinal-download-fixture-"));
  await next.loomAction("new",batchBase+"/downloads-fixture");
  await until(()=>nextShell("activeTab().url.endsWith('/downloads-fixture')&&!activeTab().loading"));
  const downloadView=()=>next.contentView.children.find(v=>v.webContents!==next.webContents&&v.getVisible()&&v.webContents.getURL().endsWith("/downloads-fixture"));
  await until(()=>!!downloadView());
  const dlSession=downloadView().webContents.session;
  const fixtureSave=(_,item)=>item.setSavePath(path.join(downloadDir,item.getFilename()));
  dlSession.on("will-download",fixtureSave);
  await downloadView().webContents.executeJavaScript("document.querySelector('#download-file').click()");
  await until(async()=>(await next.loomAction("downloads-list")).items.some(d=>d.status==="completed"&&d.name==="ordinal-fixture.bin"));
  assert.equal(fs.readFileSync(path.join(downloadDir,"ordinal-fixture.bin"),"utf8"),"Ordinal download fixture\n");
  await until(()=>!!downloadView());
  downloadView().webContents.focus();
  downloadView().webContents.sendInputEvent({type:"keyDown",keyCode:"J",modifiers:["control","shift"]});
  await until(()=>nextShell("$('modal-title').textContent==='Downloads' && $('modal-body').innerText.includes('ordinal-fixture.bin') && $('modal-body').innerText.includes('Complete')"));
  await nextShell("closeModal()");
  await until(()=>!!downloadView());
  await downloadView().webContents.executeJavaScript("document.querySelector('#slow-file').click()");
  await until(async()=>(await next.loomAction("downloads-list")).items.some(d=>d.name==="ordinal-slow.bin"&&d.status==="progressing"));
  await until(()=>nextShell("!$('download-count').hidden && $('download-count').textContent==='1' && $('modal-backdrop').hidden"));
  await nextShell("$('downloads-toolbar').click()");
  const slowId=(await next.loomAction("downloads-list")).items.find(d=>d.name==="ordinal-slow.bin").id;
  const cancelSelector="[data-download-action='"+slowId+":cancel']";
  try{
    await until(()=>nextShell("$('modal-title').textContent==='Downloads' && $('modal-body').innerText.includes('ordinal-slow.bin') && !!document.querySelector("+JSON.stringify(cancelSelector)+")"));
  }catch(error){
    console.log("Download panel fixture state",await nextShell("[$('modal-title').textContent,$('modal-backdrop').hidden,$('modal-body').innerText,state.downloads]"),await next.loomAction("downloads-list"));throw error;
  }
  assert.equal(await nextShell("$('download-count').hidden"),false);
  await nextShell("document.querySelector("+JSON.stringify(cancelSelector)+").click()");
  await until(async()=>(await next.loomAction("downloads-list")).items.some(d=>d.name==="ordinal-slow.bin"&&d.status==="cancelled"));
  await until(()=>nextShell("!!$('downloads-clear-finished')&&!$('modal-backdrop').hidden"));
  await nextShell("$('downloads-clear-finished').click()");
  await until(async()=>(await next.loomAction("downloads-list")).items.length===0);
  assert.equal(fs.readFileSync(path.join(downloadDir,"ordinal-fixture.bin"),"utf8"),"Ordinal download fixture\n");
  assert.ok((await priv.loomAction("downloads-list")).error);
  assert.ok((await next.loomAction("download-reveal","forged")).error);
  dlSession.removeListener("will-download",fixtureSave);
  // Chromium may still hold the partial file briefly after cancellation on Windows.
  await fs.promises.rm(downloadDir,{recursive:true,force:true,maxRetries:8,retryDelay:150});
  report.push("Native Chromium download completion, direct keyboard dashboard, live cancellation, private denial and record-only clearing passed.");

  fs.writeFileSync(
    path.join(__dirname, "../test-results.json"),
    JSON.stringify({ status: "passed", checks: report }, null, 2),
  );
  console.log(report.join("\n"));
  priv.close();
  next.close();
  server.close();
  app.quit();
};
