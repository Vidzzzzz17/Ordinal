const test=require("node:test");const assert=require("node:assert/strict");
const {localSearchUrl,HASH}=require("../desktop/search-companion.cjs");
test("Local queries encode only in a validated loopback destination",()=>{
 assert.equal(localSearchUrl("physics & space","http://127.0.0.1:43210"),"http://127.0.0.1:43210/?q=physics+%26+space");
 for(const url of ["https://127.0.0.1:43210","http://localhost:43210","http://example.org:43210","http://127.0.0.1:43210/x","http://user@127.0.0.1:43210","http://127.0.0.1"])assert.throws(()=>localSearchUrl("secret",url));
 assert.equal(HASH,"3387f489c4f9bc2fbd44c77bddccf46799db5ea1805bfd98694fac3f6d558dd7");
 assert.equal(localSearchUrl("लखनऊ","http://127.0.0.1:43210"),"http://127.0.0.1:43210/?q="+encodeURIComponent("लखनऊ"));
});
