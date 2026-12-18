const test=require("node:test"),assert=require("node:assert/strict"),{DeviceAccount,VERIFY}=require("../desktop/device-account.cjs");
test("official device flow, early poll guard, slow down, verified identity only, sign out",async()=>{
 let now=0,calls=[],responses=[{verification_uri:VERIFY,device_code:"secret",user_code:"ABCD-EFGH",expires_in:900,interval:5},{error:"slow_down"},{access_token:"secret-token"},{id:42,login:"vidit"}];
 const a=new DeviceAccount("testClient123",async(url,options)=>{calls.push([url,options]);return responses.shift()},()=>now);
 assert.equal(a.status().configured,true);assert.equal((await a.start()).pending.code,"ABCD-EFGH");
 assert.equal(calls[0][1].body.get("scope"),"");await a.poll();assert.equal(calls.length,1);now=5000;assert.equal((await a.poll()).pending.wait,10);now=14000;await a.poll();assert.equal(calls.length,2);now=15000;
 assert.deepEqual((await a.poll()).account,{login:"vidit",id:42});assert.equal(calls[3][0],"https://api.github.com/user");assert.equal(calls[3][1].headers.Authorization,"Bearer secret-token");assert.doesNotMatch(JSON.stringify(a.status()),/secret/);assert.equal(a.signOut().account,null);
});
test("requires client ID; denies arbitrary verification URL",async()=>{const a=new DeviceAccount(undefined);assert.equal(a.status().configured,false);await assert.rejects(a.start());const b=new DeviceAccount("validClientId",async()=>({verification_uri:"https://evil.example",device_code:"x",user_code:"ABCD-EFGH",expires_in:900,interval:5}));await assert.rejects(b.start());assert.equal(b.status().pending,null)});
