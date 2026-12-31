const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const {createBookmarkSources} = require("../desktop/bookmark-sources.cjs");

function profile(root,browser,profileName,body) {
  const directory = path.join(root,...browser,profileName);
  fs.mkdirSync(directory,{recursive:true});
  const file = path.join(directory,"Bookmarks");
  fs.writeFileSync(file,body);
  return file;
}
const chrome = ["Google","Chrome","User Data"];
const edge = ["Microsoft","Edge","User Data"];
const raw = JSON.stringify({roots:{bookmark_bar:{type:"folder",name:"Bookmarks bar",children:[
  {type:"url",name:"New",url:"https://example.test/new",meta_info:{private:"NEVER_RETURN"}},
  {type:"url",name:"Existing",url:"https://example.test/old"},
  {type:"url",name:"Nested bad",url:"chrome://settings"}
]}}});

test("detects only known bookmark files and reads selected profile into a bounded, normalized preview", async t => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"ordinal-bookmarks-"));
  t.after(()=>fs.rmSync(root,{force:true,recursive:true}));
  const valid=profile(root,chrome,"Default",raw);
  const bad=profile(root,edge,"Profile 2","not a browser bookmark JSON");
  const other=profile(root,chrome,"Other",raw);
  profile(root,chrome,"Profile 11","{broken");
  fs.writeFileSync(path.join(path.dirname(valid),"Login Data"),"private contents not queried");
  const src=createBookmarkSources({platform:"win32",env:{LOCALAPPDATA:root}});
  const list=await src.list();
  assert.deepEqual(list.profiles.map(p=>p.label),["Chrome · Default profile","Chrome · Profile 11","Edge · Profile 2"]);
  assert.equal(list.profiles[0].size,Buffer.byteLength(raw));
  assert.ok(!JSON.stringify(list).includes(root));
  assert.ok(!JSON.stringify(list).includes("example.test"));
  assert.ok((await src.read(valid,[])).error); // arbitrary paths rejected
  assert.ok((await src.read("bogus",[])).error);
  const result=await src.read(list.profiles[0].id,[{url:"https://example.test/old"}]);
  assert.deepEqual(result.plan.items,[{url:"https://example.test/new",title:"New",folder:"Bookmarks bar"}]);
  assert.equal(result.plan.duplicate,1);
  assert.equal(result.plan.skipped,1);
  assert.ok(!JSON.stringify(result).includes("NEVER_RETURN"));
  assert.equal(fs.readFileSync(valid,"utf8"),raw);
  assert.equal(fs.readFileSync(other,"utf8"),raw);
  assert.ok((await src.read(list.profiles[1].id,[])).error);
  assert.ok((await src.read(list.profiles[2].id,[])).error);
  fs.unlinkSync(bad);
  assert.ok((await src.read(list.profiles[2].id,[])).error);
  await src.list();
  assert.ok((await src.read(list.profiles[0].id,[])).error); // rescan invalidates stale choices
});

test("oversize profiles and linked folders never expose content; non-Windows falls back to export", async t => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"ordinal-bookmarks-"));
  t.after(()=>fs.rmSync(root,{force:true,recursive:true}));
  const big=profile(root,chrome,"Default","x".repeat(6_000_001));
  const outside=profile(root,["outside"],"Secret",raw);
  fs.symlinkSync(path.dirname(outside), path.join(path.dirname(path.dirname(big)),"Profile 99"),"junction");
  const src=createBookmarkSources({platform:"win32",env:{LOCALAPPDATA:root}});
  const found=await src.list();
  assert.deepEqual(found.profiles.map(p=>p.label),["Chrome · Default profile"]);
  assert.match((await src.read(found.profiles[0].id,[])).error,/over 6 MB/);
  fs.rmSync(path.dirname(big),{recursive:true,force:true});
  fs.symlinkSync(path.dirname(outside),path.dirname(big),"junction");
  assert.ok((await src.read(found.profiles[0].id,[])).error);
  const fallback=createBookmarkSources({platform:"linux",env:{LOCALAPPDATA:root}});
  assert.deepEqual(await fallback.list(),{supported:false,profiles:[]});
  assert.ok((await fallback.read(found.profiles[0].id,[])).error);
});
