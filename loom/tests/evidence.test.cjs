const test=require("node:test"),assert=require("node:assert/strict"),{terms,excerpts,brief}=require("../ui/evidence.js");
test("evidence ranks distinct literal source excerpts by term coverage without inventing text",()=>{
 assert.deepEqual(terms("Price price, battery warranty!"),["price","battery","warranty"]);
 const text="Battery lasts 4 hours.\nPrice and warranty are listed here.\nBattery price warranty details are missing.";
 const result=excerpts(text,"price battery warranty");
 assert.deepEqual(result,[{quote:"Battery price warranty details are missing.",coverage:3},{quote:"Price and warranty are listed here.",coverage:2}]);
 assert.deepEqual(excerpts(text,"unrelated"),[]);
});
test("bounded excerpts, Unicode terms, and untrusted HTML only as plain text",()=>{
 assert.deepEqual(terms("हिन्दी 価格"),["हिन्दी","価格"]);
 const result=excerpts("<img src=x> warranty "+"a".repeat(1000),"warranty");
 assert.ok(result[0].quote.startsWith("<img src=x>"));assert.ok(result[0].quote.length<=322);
 assert.deepEqual(excerpts("a".repeat(100000)+" warranty","warranty"),[]);
 assert.ok(brief([{title:"Source",url:"https://example.org/",status:"Matching excerpts",matches:result}],"warranty").includes("https://example.org/"));
});
