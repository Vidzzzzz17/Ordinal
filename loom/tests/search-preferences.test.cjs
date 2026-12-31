const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {destination,navigationIntent,startupURL,SEARCH_ENGINES,validEngine}=require("../shared/navigation.cjs");
const {readSearchPreferences,selectSearchPreference}=require("../desktop/search-preferences.cjs");

test("seven search engines route only submitted query text, never explicit addresses",()=>{
 const expected={
  duckduckgo:"https://duckduckgo.com/?q=",google:"https://www.google.com/search?q=",bing:"https://www.bing.com/search?q=",
  brave:"https://search.brave.com/search?q=",ecosia:"https://www.ecosia.org/search?q=",startpage:"https://www.startpage.com/sp/search?query=",yahoo:"https://search.yahoo.com/search?p="
 };
 assert.deepEqual(SEARCH_ENGINES,expected);
 const text="किताब & science?#";
 for(const [id,base] of Object.entries(expected)){
  assert.equal(destination(text,id),base+encodeURIComponent(text));
  assert.equal(destination("example.com/test",id),"https://example.com/test");
  assert.equal(destination("https://duckduckgo.com/?q=explicit",id),"https://duckduckgo.com/?q=explicit");
  assert.equal(destination("http://127.0.0.1:3000/",id),"http://127.0.0.1:3000/");
  for(const bad of ["javascript:alert(1)","https://user:pass@example.com","file:///secret","//example.com","example.com:99999","foo\\bar","a\u0000b"])assert.equal(destination(bad,id),"",bad);
 }
 assert.equal(destination("query","constructor"),"");
 assert.equal(destination("query","https://example.org"),"");
 assert.equal(validEngine("__proto__"),false);
 assert.deepEqual(navigationIntent("\ud800"),{kind:"query",query:"\ufffd"});
});
test("legacy preference migrates safely and explicit local choice preserves last web provider",()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"ordinal-prefs-"));
 try {
  const file=path.join(dir,"search-provider.json");
  assert.deepEqual(readSearchPreferences(file),{provider:"duckduckgo",webProvider:"duckduckgo"});
  fs.writeFileSync(file,'{"provider":"web"}');
  assert.deepEqual(readSearchPreferences(file),{provider:"duckduckgo",webProvider:"duckduckgo"});
  let pref=selectSearchPreference(file,readSearchPreferences(file),"brave",true);
  assert.deepEqual(readSearchPreferences(file),{provider:"brave",webProvider:"brave"});
  pref=selectSearchPreference(file,pref,"substrate",true);
  assert.deepEqual(readSearchPreferences(file),{provider:"substrate",webProvider:"brave"});
  assert.throws(()=>selectSearchPreference(file,pref,"substrate",false),/available/);
  assert.throws(()=>selectSearchPreference(file,pref,"invalid",true),/available/);
  assert.deepEqual(readSearchPreferences(file),pref);
  assert.throws(()=>selectSearchPreference(path.join(dir,"missing","prefs"),pref,"google",true),/previous choice/);
  fs.writeFileSync(file,'{"provider":"invalid","webProvider":"not-engine"}');
  assert.deepEqual(readSearchPreferences(file),{provider:"duckduckgo",webProvider:"duckduckgo"});
 } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

test("launch arguments open only explicit credential-free HTTP(S) addresses",()=>{
 assert.equal(startupURL(["--flag","https://example.org/a?q=b"]),"https://example.org/a?q=b");
 assert.equal(startupURL(["https://user:pw@example.org","file:///private","my query","--flag=https://evil.example"]),"");
 assert.equal(startupURL(["http://127.0.0.1:3456/ordinal-installed-check"]),"http://127.0.0.1:3456/ordinal-installed-check");
});
