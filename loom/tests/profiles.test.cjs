const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {openProfiles,MAX}=require("../desktop/profiles.cjs");
const {readSearchPreferences,selectSearchPreference}=require("../desktop/search-preferences.cjs");
function fixture(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),"ordinal-profile-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return root;}
test("profiles keep legacy Personal paths and independent persistent partitions",t=>{
 const root=fixture(t),p=openProfiles(root),a=p.create("Work"),b=p.create("Study"),defaultLoc=p.location("default"),work=p.location(a.id),study=p.location(b.id);
 assert.deepEqual(defaultLoc,{directory:root,webPartition:"persist:loom",shellPartition:null});
 assert.notEqual(work.webPartition,study.webPartition);assert.notEqual(work.shellPartition,work.webPartition);
 assert.ok(work.directory.startsWith(path.join(root,"browser-profiles")+path.sep));
 const file=path.join(work.directory,"search-provider.json");
 selectSearchPreference(file,readSearchPreferences(file),"brave",false);
 assert.equal(readSearchPreferences(path.join(root,"search-provider.json")).provider,"duckduckgo");
 assert.equal(readSearchPreferences(file).provider,"brave");
 assert.deepEqual(openProfiles(root).list().map(x=>x.name),["Personal","Work","Study"]);
});
test("profile registry bounds and rejects path injection, duplicates and unknown IDs",t=>{
 const root=fixture(t),p=openProfiles(root);p.create("Work");
 for(const n of ["Personal","work","","\u0000bad","x".repeat(41)])assert.throws(()=>p.create(n));
 for(const id of ["../escape","default/../a","unknown","00000000-0000-0000-0000-000000000000"])assert.throws(()=>p.location(id));
 for(let i=2;i<MAX;i++)p.create("Profile "+i);
 assert.equal(p.list().length,MAX);assert.throws(()=>p.create("one more"));
});
test("corrupt manifest never overwrites or blocks legacy profile access",t=>{
 const root=fixture(t),f=path.join(root,"ordinal-profiles.json");fs.writeFileSync(f,"bad JSON");
 const p=openProfiles(root);assert.throws(()=>p.list());assert.throws(()=>p.create("Test"));assert.equal(fs.readFileSync(f,"utf8"),"bad JSON");assert.equal(p.location("default").directory,root);
});

test("renaming preserves profile identifier, partition, and stored data",t=>{
 const root=fixture(t),p=openProfiles(root),a=p.create("Studio"),loc=p.location(a.id);
 fs.writeFileSync(path.join(loc.directory,"notes.txt"),"original");
 const changed=p.rename(a.id,"Studio Research");
 assert.equal(changed.id,a.id);assert.equal(p.lookup(a.id).name,"Studio Research");
 assert.deepEqual(p.location(a.id),loc);assert.equal(fs.readFileSync(path.join(loc.directory,"notes.txt"),"utf8"),"original");
 assert.throws(()=>p.rename(a.id,"Personal"));assert.throws(()=>p.rename("default","Other"));
});
