const fs=require("node:fs");
const fsp=require("node:fs/promises");
const path=require("node:path");
const os=require("node:os");
const {createHash}=require("node:crypto");
const {spawn,spawnSync}=require("node:child_process");
const HASH="f981dbfb3ca1e740c6a5b51b5b19ccf83a4ad627d50dc87b065a3eba8892335a";
async function digest(file){
 const info=await fsp.lstat(file);
 if(!info.isFile()||info.isSymbolicLink()||info.size>250_000_000) throw Error("Choose the verified Substrate Search 0.7 Windows EXE.");
 const hash=createHash("sha256"); for await(const data of fs.createReadStream(file)) hash.update(data); return hash.digest("hex");
}
function localSearchUrl(raw,origin){
 const url=new URL(origin);
 if(url.protocol!=="http:"||url.hostname!=="127.0.0.1"||!url.port||url.username||url.password||url.pathname!=="/"||url.search||url.hash)throw Error("Invalid local Search origin");
 url.searchParams.set("q", String(raw).trim()); return url.href;
}
class Companion{
 constructor(){this.child=null;this.origin=null;this.starting=false;this.generation=0;}
 async start(file){
  if(this.origin&&this.child?.exitCode===null)return this.origin;
  if(this.starting)throw Error("Search is already starting.");
  this.starting=true; const gen=++this.generation;
  let dir,child;
  try{
   if(await digest(file)!==HASH)throw Error("Search EXE checksum did not match the verified 0.7 build.");
   dir=await fsp.mkdtemp(path.join(os.tmpdir(),"ordinal-search-"));
   const exe=path.join(dir,"Substrate-Search.exe");
   await fsp.copyFile(file,exe,fs.constants.COPYFILE_EXCL);
   if(await digest(exe)!==HASH)throw Error("Search EXE changed during setup.");
   if(gen!==this.generation)throw Error("Search startup cancelled.");
   child=spawn(exe,["--port","0","--no-browser"],{cwd:dir,windowsHide:true,shell:false,stdio:["ignore","pipe","ignore"]});
   this.child=child; child.once("close",()=>{if(this.child===child){this.child=null;this.origin=null;}void fsp.rm(dir,{recursive:true,force:true}).catch(()=>{});});
   const origin=await new Promise((resolve,reject)=>{
    let buf="";const timer=setTimeout(()=>reject(Error("Search did not start within 45 seconds.")),45000);
    const done=(err,value)=>{clearTimeout(timer);err?reject(err):resolve(value);};
    child.once("error",e=>done(e));child.once("exit",()=>done(Error("Search companion stopped.")));
    child.stdout.on("data",chunk=>{buf=(buf+chunk.toString("utf8")).slice(-8192);const match=buf.match(/(?:^|\r?\n)Search at (http:\/\/127\.0\.0\.1:\d{1,5})\r?\n/);if(match)done(null,match[1]);});
   });
   const response=await fetch(origin+"/",{redirect:"error",signal:AbortSignal.timeout(5000)});
   if(!response.ok||!(await response.text()).includes("Substrate Search 0.7 · Searches this index"))throw Error("Unexpected local companion response.");
   if(gen!==this.generation||child.exitCode!==null)throw Error("Search was stopped.");
   this.origin=origin;return origin;
  }catch(e){this.stop();if(dir&&!child)await fsp.rm(dir,{recursive:true,force:true}).catch(()=>{});throw e;}
  finally{this.starting=false;}
 }
 stop(){
  this.generation++;this.origin=null;
  const child=this.child;this.child=null;
  if(child&&child.exitCode===null&&child.pid){
   const root=process.env.SystemRoot||"C:\\Windows";
   spawnSync(path.join(root,"System32","taskkill.exe"),["/PID",String(child.pid),"/T","/F"],{windowsHide:true,shell:false,stdio:"ignore",timeout:5000});
  }
 }
}
module.exports={Companion,HASH,digest,localSearchUrl};
