const { test } = require("node:test");
const assert = require("node:assert/strict");
const tools = require("../ui/tab-tools.js");
const { matchExcerpt } = require("../ui/find-across.js");
const { localQuery } = require("../ui/sidebar-tools.js");
const row=(id,fields={})=>({id,url:"https://example.org/"+id,title:"Site "+id,...fields});
const state=(ids,active=1)=>({tabs:ids.map(id=>row(id)),active,panes:[]});

test("recent order follows activation, keeps restored background tabs and prunes closed IDs",()=>{
  const trail=tools.track();
  let old=state([]);
  for(const active of [1,3,2,2,1]) {
    const now=state([1,2,3,4],active);
    trail.update(old,now);
    old=now;
  }
  assert.deepEqual(trail.ordered(old).map(t=>t.id),[1,2,3,4]);
  const current=state([1,3,4],3);
  trail.update(old,current);
  assert.deepEqual(trail.ordered(current).map(t=>t.id),[3,1,4]);
  assert.equal(trail.closed.length,1);
  assert.equal(trail.closed[0].url,row(2).url);
});

test("closed tabs store only the last 25 web tabs, clear in private windows and retain no page content",()=>{
  const trail=tools.track(), before=state(Array.from({length:40},(_,i)=>i));
  before.tabs.push(row(41,{url:"file:///secret"}),row(42,{url:""}),row(43,{group:"Work",alias:"API",text:"not saved"}));
  const now=state([]);
  trail.update(before,now);
  assert.equal(trail.closed.length,25);
  assert.equal(trail.closed[0].text,undefined);
  assert.equal(tools.filter(trail.closed,"work Api").length,1);
  assert.ok(trail.closed.every(t=>t.url.startsWith("https://")));
  trail.update(before,{...now,privateMode:true});
  assert.deepEqual(trail.closed,[]);
});

test("sleep excludes active, pinned, split, loading, audible, sleeping, failed and blank pages",()=>{
  const s=state([1,2,3]);s.panes=[1,2];
  for(const key of ["pinned","loading","audible","sleeping","error"])s.tabs.push(row(key,{[key]:true}));
  s.tabs.push(row(4,{url:""}));
  assert.deepEqual(tools.candidates(s,"sleep").map(t=>t.id),[3]);
});
test("duplicate review preserves a live copy and distinguishes query strings and fragments",()=>{
  const s=state([1,2]);const url=row(2).url;
  s.tabs[1].sleeping=true;
  s.tabs.push(row(3,{url}),row(4,{url}),row(5,{url:url+"?a"}),row(6,{url:url+"#x"}),row(7,{url:row(1).url}));
  assert.deepEqual(tools.candidates(s,"duplicates").map(t=>t.id),[2,4,7]);
  s.tabs[3].pinned=true;
  assert.deepEqual(tools.candidates(s,"duplicates").map(t=>t.id),[2,3,7]);
  assert.deepEqual(tools.candidates(s,"unknown"),[]);
});
test("sidebar keys ignore counter-only updates but follow focus, labels, groups, audio and folded state",()=>{
  const s=state([1,2,3]), key=tools.sidebarKey(s,[]);
  assert.equal(tools.sidebarKey({...s,count:22,protection:{hits:10}},[]),key);
  assert.notEqual(tools.sidebarKey(s,["Closed"]),key);
  assert.notEqual(tools.sidebarKey({...s,active:2},[]),key);
  for(const change of [{alias:"Named"},{group:"Study"},{audible:true},{sleeping:true}])
    assert.notEqual(tools.sidebarKey({...s,tabs:[{...s.tabs[0],...change},...s.tabs.slice(1)]},[]),key);
});
test("cross-tab search uses literal phrases, bounded plain-text excerpts and local-only prefixes",()=>{
  assert.deepEqual(matchExcerpt("Intro\n  [C++] $5 tail","[c++] $5"),{before:"Intro ",match:"[C++] $5",after:" tail"});
  assert.equal(matchExcerpt("Hello",".*"),null);
  assert.equal(matchExcerpt("a".repeat(100000)+"end","end"),null);
  assert.equal(matchExcerpt("Hi",""),null);
  assert.equal(matchExcerpt(null,"x"),null);
  assert.equal(matchExcerpt("x".repeat(1000)+"needle","needle").before.length,61);
  for(const kind of ["recent","closed","find"])assert.deepEqual(localQuery("@"+kind+" TWO words"),{kind,query:"TWO words"});
  assert.equal(localQuery("@finder"),null);
});
