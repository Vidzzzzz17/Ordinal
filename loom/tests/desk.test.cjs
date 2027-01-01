const test=require("node:test"),assert=require("node:assert/strict");
const Desk=require("../ui/desk.js");
const page={id:"a",url:"https://example.org/budget?private=1"};
test("Focus uses a deadline across suspended intervals, supports pause and stop",()=>{
  let now=0;
  const timer=Desk.timer(()=>now);
  timer.start(1);assert.equal(timer.status().active,false);
  timer.start(25);now+=61000;timer.toggle();now+=300000;
  assert.equal(timer.status().time,"23:59");
  timer.toggle();now+=1440000;assert.ok(timer.status().finished);
  timer.stop();assert.equal(timer.status().active,false);
});
test("Peek and tab brief exclude private, invalid, sleeping and changed sources",()=>{
  assert.ok(Desk.current(page,{tabs:[page]}));
  assert.equal(Desk.current(page,{tabs:[page],privateMode:true}),false);
  for(const patch of [{url:"file:///a"},{url:"https://user:pass@example.org"},{url:"https://other.test"},{sleeping:true},{loading:true},{error:true},{id:"b"}])
    assert.equal(Desk.current(page,{tabs:[{...page,...patch}]}),false);
});
test("Excerpts are literal, bounded, unique and ranked by the requested words",()=>{
  const quote="We saw solar energy storage on the coast.";
  assert.deepEqual(Desk.extract("Noise\n"+quote+"\n"+quote,"solar storage"),[quote]);
  assert.deepEqual(Desk.extract(quote,"ocean"),[]);
  assert.ok(Desk.extract("z".repeat(555)+" solar","solar")[0].length<=272);
  assert.equal(Desk.extract("x".repeat(100001)+" solar","solar").length,0);
  assert.ok(Desk.lines("<img src=x>")[0].includes("<img"));
});
test("Ask drafts cite only excerpted domains and stay within Android's prompt limit",()=>{
  const row={tab:page,quotes:["A".repeat(270),"B".repeat(270)]};
  const draft=Desk.draft([row,row,row],"long".repeat(25),"plan",1000);
  assert.ok(draft.length<=1000);assert.ok(draft.includes("[3] example.org"));
  assert.ok(!draft.includes("private=1"));
  assert.equal(Desk.draft([{tab:page,quotes:[]}],"","study",4000),"");
});
