const {test}=require("node:test"), assert=require("node:assert/strict");
const {shortcut,recentHistory,viewIdentity}=require("../desktop/window-tools.cjs");
test("native keyboard commands respect modifier and event type",()=>{
  assert.equal(shortcut({type:"keyDown",key:"ArrowLeft",alt:true}),"back");
  assert.equal(shortcut({type:"keyDown",key:"ArrowRight",alt:true}),"forward");
  assert.equal(shortcut({type:"keyDown",key:"h",control:true}),"history");
  assert.equal(shortcut({type:"keyDown",key:"J",control:true,shift:true}),"downloads");
  assert.equal(shortcut({type:"keyDown",key:"J",control:true}),"");
  assert.equal(shortcut({type:"keyUp",key:"ArrowLeft",alt:true}),"");
  assert.equal(shortcut({type:"keyDown",key:"ArrowLeft",alt:true,control:true}),"");
  assert.equal(shortcut({type:"keyDown",key:"H",control:true,shift:true}),"");
});
test("history is bounded, private-free, immutable and clearable",()=>{
  const h=recentHistory(false,()=>123);
  for(let i=0;i<260;i++)h.visit("https://example.org/"+i,"Page");
  h.visit("https://example.org/259","Updated");
  h.visit("javascript:alert(1)","bad");
  h.visit("https://u:p@example.org","bad");
  assert.equal(h.list().length,250);
  assert.equal(h.list()[0].title,"Updated");
  h.title("https://example.org/259","New title");
  const copy=h.list();copy[0].title="Changed";assert.equal(h.list()[0].title,"New title");
  h.clear();assert.deepEqual(h.list(),[]);
  const privateHistory=recentHistory(true);
  privateHistory.visit("https://example.org","secret");assert.deepEqual(privateHistory.list(),[]);
});
test("native surface identity follows active pane and navigation, not passive tab metadata",()=>{
  const tabs=[{id:"a",url:"https://a.test",title:"A"},{id:"b",url:"https://b.test"}];
  const start=viewIdentity(tabs,"a",[]);
  assert.equal(start,viewIdentity([{...tabs[0],title:"Changed"},{...tabs[1],url:"https://c.test"}],"a",[]));
  assert.notEqual(start,viewIdentity(tabs,"b",[]));
  assert.notEqual(start,viewIdentity(tabs,"a",["a","b"]));
  assert.notEqual(start,viewIdentity([{...tabs[0],navigationGeneration:1},tabs[1]],"a",[]));
});
