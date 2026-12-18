const test=require("node:test");const assert=require("node:assert/strict");
const {localSearchUrl,HASH}=require("../desktop/search-companion.cjs");
test("Local queries encode only in a validated loopback destination",()=>{
 assert.equal(localSearchUrl("physics & space","http://127.0.0.1:43210"),"http://127.0.0.1:43210/?q=physics+%26+space");
 for(const url of ["https://127.0.0.1:43210","http://localhost:43210","http://example.org:43210","http://127.0.0.1:43210/x","http://user@127.0.0.1:43210","http://127.0.0.1"])assert.throws(()=>localSearchUrl("secret",url));
 assert.match(HASH,/^[a-f0-9]{64}$/);
});
