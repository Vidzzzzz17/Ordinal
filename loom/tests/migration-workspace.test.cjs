const test = require("node:test");
const assert = require("node:assert/strict");
const migration = require("../ui/migration.js");
const organizer = require("../ui/organizer.js");
const notes = require("../ui/research.js");
const {snapshot,validateSaved} = require("../desktop/recovery.cjs");

test("Netscape HTML preserves nested folders and escaped titles, ignores unsafe and duplicate links", () => {
  const html='<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<DL><p>\n<DT><H3>Work &amp; life</H3><DL><p><DT><H3>Study</H3><DL>\n'+
    '<DT><A HREF="https://example.org/?a=1&amp;b=2" ICON="data:image/png;base64,X">Notes &#x1f33f; &lt;x&gt;</A>\n'+
    '<DT><A href="javascript:alert(1)">Code</A><DT><A HREF="https://u:p@site.com/">Secret</A></DL></DL>'+
    '<a href="https://existing.com">Other</a><a HREF="data:text/html,test">Data</a>'+
    "<A HREF='https://ok.test'>OK</A><A href=https://ok.test>repeat</A></DL>";
  const parsed=migration.parse(html,[{url:"https://existing.com/"}]);
  assert.equal(parsed.skipped,3);
  assert.equal(parsed.duplicate,2);
  assert.deepEqual(parsed.items,[{url:"https://example.org/?a=1&b=2",title:"Notes 🌿 <x>",folder:"Work & life / Study"},
    {url:"https://ok.test/",title:"OK",folder:""}]);
  const exported=migration.exportHTML(parsed.items);
  assert.ok(!exported.includes("<x>"));
  assert.deepEqual(migration.parse(exported).items,parsed.items);
});

test("Chromium imports only explicit web bookmark nodes",()=>{
  const text=JSON.stringify({roots:{bookmark_bar:{name:"Bar",children:[
    {type:"url",name:"A",url:"https://a.example"},
    {type:"folder",name:"Work",children:[{type:"url",name:"B",url:"https://b.example",meta_info:{private:"no"}}]},
    {type:"url",name:"C",url:"chrome://flags"},{name:"D",url:"https://site.test"}]}}});
  const plan=migration.parse(text);
  assert.deepEqual(plan.items.map(i=>i.folder),["Bar","Bar / Work"]);
  assert.equal(plan.skipped,1);
  assert.ok(!JSON.stringify(plan).includes("meta_info"));
  assert.throws(()=>migration.parse('{"unrelated":true}'));
  assert.throws(()=>migration.parse(".".repeat(6000001)));
});
test("Arc markdown and OneTab exports can be reviewed as data, with bounded batches",()=>{
  assert.equal(migration.parse("## Stuff\n- [My site](https://example.com)").items[0].folder,"Stuff");
  const lines=Array.from({length:2001},(_,i)=>"https://example.org/"+i+" | Entry "+i).join("\n");
  const plan=migration.parse(lines);
  assert.equal(plan.items[0].title,"Entry 0");
  assert.equal(plan.overflow,1);
  assert.equal(migration.parse(lines,plan.items).items.length,1);
});
const tabs=()=>["first","second","third","fourth"].map((id,i)=>({id,title:id,pinned:i===0,url:"https://example.org/"+i}));
test("native order keeps pinned tabs separate, groups adjacent and underlying tabs intact",()=>{
  const list=tabs();
  let order=organizer.group(list,["first","second","fourth"],"Study");
  order[1].alias="My guide";
  const sorted=organizer.apply(list,order);
  assert.equal(sorted[0].group,"");
  assert.equal(sorted[1].alias,"My guide");
  assert.equal(sorted[2],list[3]);
  assert.equal(organizer.move(sorted,"second","first",false),null);
  order=organizer.move(sorted,"third","second",true);
  assert.equal(order[2].group,"Study");
  const saved=snapshot(sorted,"second",["second","fourth"]);
  assert.equal(validateSaved(saved).tabs[1].alias,"My guide");
  assert.equal(validateSaved(saved).tabs[2].group,"Study");
});
test("stale and duplicate tab operations never mutate native tabs",()=>{
  const list=tabs();
  const order=organizer.rows(list);
  order[1].alias="changed";
  order[2].id=order[1].id;
  assert.equal(organizer.apply(list,order),null);
  assert.equal(list[1].alias,undefined);
  assert.equal(organizer.apply(list,order.slice(1)),null);
});
test("source notes are explicit, editable, removable and absent in private windows",()=>{
  let value;
  const store={getItem:()=>value,setItem:(_,v)=>{value=v;}};
  const [one,two]=tabs();
  notes.update(store,false,one,"abc");
  notes.update(store,false,one,"new text");
  const saved=notes.list(store,false);
  assert.equal(saved.length,1);
  assert.match(notes.brief([one],saved),/new text/);
  assert.doesNotMatch(notes.brief([two],saved),/new text/);
  assert.deepEqual(notes.list(null,true),[]);
  assert.throws(()=>notes.update(store,true,two,"secret"));
  assert.throws(()=>notes.update(store,false,{url:"file:///a"},"data"));
  notes.update(store,false,one,null);
  assert.deepEqual(notes.list(store,false),[]);
});
