const {EventEmitter}=require("node:events"),test=require("node:test"),assert=require("node:assert/strict"),path=require("node:path");
const {downloadLedger}=require("../desktop/downloads.cjs");
class Item extends EventEmitter{
 constructor(name="sample.bin"){super();this.name=name;this.received=3;this.total=12;this.paused=false;this.path=path.resolve("sample.bin")}
 getFilename(){return this.name}getURL(){return "https://example.org/private-token"}getReceivedBytes(){return this.received}getTotalBytes(){return this.total}getSavePath(){return this.path}isPaused(){return this.paused}canResume(){return this.paused}
 pause(){this.paused=true}resume(){this.paused=false}cancel(){this.emit("done",{},"cancelled")}
}
test("download ledger tracks bytes, pauses, resumes and reveals only completed exact path",()=>{
 const d=downloadLedger(false),i=new Item();assert.ok(d.track(i));let row=d.list()[0];
 assert.equal(row.host,"example.org");assert.equal(row.received,3);assert.equal(row.total,12);assert.equal(row.status,"progressing");assert.equal(d.reveal(row.id),"");
 assert.ok(d.command(row.id,"pause").ok);assert.equal(d.list()[0].paused,true);assert.ok(d.command(row.id,"resume").ok);assert.equal(d.list()[0].paused,false);
 i.received=12;i.emit("done",{},"completed");row=d.list()[0];assert.equal(row.status,"completed");assert.equal(d.reveal(row.id),i.path);assert.equal(row.canReveal,true);
 assert.ok(d.command(row.id,"cancel").error);assert.equal(d.reveal("../arbitrary"),"");assert.ok(d.clearFinished().ok);assert.deepEqual(d.list(),[]);d.dispose();
});
test("private ledger never exposes or tracks downloads; cancel is scoped by opaque ID",()=>{
 const privateLedger=downloadLedger(true),i=new Item();assert.equal(privateLedger.track(i),false);assert.deepEqual(privateLedger.list(),[]);assert.ok(privateLedger.clearFinished().error);
 const d=downloadLedger(false);d.track(i);const id=d.list()[0].id;assert.ok(d.command("forged","cancel").error);assert.equal(d.list()[0].status,"progressing");assert.ok(d.command(id,"cancel").ok);assert.equal(d.list()[0].status,"cancelled");assert.equal(d.reveal(id),"");d.dispose();
});
test("active transfers are never evicted; completed records can be evicted without deleting files",()=>{
 const d=downloadLedger(false),first=new Item();d.track(first);
 for(let i=1;i<60;i++)assert.ok(d.track(new Item("file "+i)));
 assert.equal(d.track(new Item("overflow")),false);assert.equal(d.summary().active,60);
 first.emit("done",{},"completed");assert.ok(d.track(new Item("replacement")));assert.equal(d.summary().active,60);assert.equal(d.list().length,60);d.dispose();
});
