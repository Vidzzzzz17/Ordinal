const {test}=require("node:test"),assert=require("node:assert/strict");
const W=require("../ui/workflows.js"),{reviewedLink,captureMatches}=require("../desktop/page-actions.cjs");
function memory(){const m=new Map();return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};}
test("Task Desk persists reviewed local steps and source links",()=>{
  const storage=memory(),s=W.open(storage,false);
  const item=s.add({title:"Compare sources",steps:[{label:"Read"},{label:"Compare"}],sources:["https://example.org","https://example.org/","file:///secret","https://u:p@example.org"]},"task1");
  assert.deepEqual(item.sources,["https://example.org/"]);
  s.toggle("task1",0);assert.equal(W.open(storage,false).list()[0].steps[0].done,true);
  assert.equal(s.list()[0].steps[1].done,false);
  assert.throws(()=>s.toggle("task1",3));
  assert.throws(()=>s.add({title:"Repeat",steps:[{label:"Read"}]},"task1"));
  s.remove("task1");assert.deepEqual(s.list(),[]);
});
test("Task Desk is bounded and private mode never reads storage",()=>{
  const storage=memory(),s=W.open(storage,false);
  assert.throws(()=>W.open({getItem(){throw Error("read")}},true),/private/);
  assert.throws(()=>s.add({title:"Empty",steps:[]},"bad"));
  assert.throws(()=>s.add({title:"Long",steps:Array.from({length:11},()=>({label:"step"}))},"bad"));
  for(let i=0;i<24;i++)s.add({title:"Task",steps:[{label:"step"}]},String(i));
  assert.throws(()=>s.add({title:"Extra",steps:[{label:"step"}]},"extra"),/Remove/);
});
test("Link choices require the unchanged source and explicit web link",()=>{
  const source={id:"a",url:"https://example.org/",loading:false};
  const request={sourceId:"a",sourceUrl:source.url,url:"https://example.com/path",mode:"split"};
  assert.deepEqual(reviewedLink(request,source),{url:request.url,mode:"split"});
  for(const p of [{...request,mode:"fetch"},{...request,url:"file:///secret"},{...request,url:"javascript:1"},{...request,url:"https://user:p@example.org"},{...request,sourceUrl:"https://other.org"}])assert.equal(reviewedLink(p,source),null);
  assert.equal(reviewedLink(request,{...source,loading:true}),null);
});
test("Screenshot export requires an exact reviewed token and current tab generation",()=>{
  const tab={id:"a",url:"https://example.org/"},saved={...tab,token:"one",generation:0};
  assert.equal(captureMatches(saved,{token:"one"},tab,false),true);
  assert.equal(captureMatches(saved,{token:"two"},tab,false),false);
  assert.equal(captureMatches(saved,{token:"one"},tab,true),false);
  assert.equal(captureMatches(saved,{token:"one"},{...tab,navigationGeneration:1},false),false);
  assert.equal(captureMatches(saved,{token:"one"},{...tab,url:"https://other.org"},false),false);
});
