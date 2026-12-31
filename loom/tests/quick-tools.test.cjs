const {test}=require("node:test"), assert=require("node:assert/strict");
const Quick=require("../ui/quick-tools.js");
const {SEARCH_ENGINES}=require("../shared/navigation.cjs");
test("one-time search routes only to a known provider and encodes query",()=>{
  assert.deepEqual(Quick.engines,SEARCH_ENGINES);
  for(const [id,prefix] of Object.entries(SEARCH_ENGINES)) assert.equal(Quick.once("a & café",id),prefix+"a%20%26%20caf%C3%A9");
  for(const id of ["constructor","__proto__","substrate","https://example.com"])assert.equal(Quick.once("test",id),"");
  for(const q of ["  ","abc\n123","x".repeat(2001),"\ud800"])assert.equal(Quick.once(q,"google"),"");
});
test("batch reviews explicit safe web addresses without opening duplicates",()=>{
  const result=Quick.review("https://example.com\nhttps://EXAMPLE.com/\nhttp://localhost:8080/path\nhttps://user:pass@example.org\njavascript:alert(1)\nhttps://example.net/hi there\nhttps://already.test/",[{url:"https://already.test/"}]);
  assert.deepEqual(result.pages.map(p=>p.url),["https://example.com/","http://localhost:8080/path"]);
  assert.equal(result.invalid,3);
  assert.equal(result.duplicates,2);
});
test("batch commit is bounded and refuses stale or invalid selections",()=>{
  const p=Quick.review("https://a.test\nhttps://b.test").pages;
  assert.deepEqual(Quick.select(p,[]),p);
  assert.throws(()=>Quick.select(p,[{url:p[0].url}]),/changed/);
  assert.throws(()=>Quick.select([],[]),/1–12/);
  assert.throws(()=>Quick.select(Array.from({length:13},(_,i)=>({url:"https://a.test/"+i})),[]),/1–12/);
  assert.throws(()=>Quick.review("x".repeat(48001)),/48,000/);
  assert.throws(()=>Quick.review("https://a.test\n".repeat(61)),/60 lines/);
});
