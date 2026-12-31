// CI-only local HTTP fixture for the separately installed Windows executable.
const http=require("node:http"),fs=require("node:fs");
const [portFile,hitFile]=process.argv.slice(2);
if(!portFile||!hitFile) throw Error("fixture paths required");
const server=http.createServer((req,res)=>{
  if(req.url!=="/ordinal-installed-check"){res.writeHead(404);return res.end();}
  fs.writeFileSync(hitFile,"navigation received");
  res.writeHead(200,{"Content-Type":"text/html","Cache-Control":"no-store"});
  res.end("<title>Ordinal installer navigation check</title><h1>Ordinal native browser is working</h1>");
});
server.listen(0,"127.0.0.1",()=>fs.writeFileSync(portFile,String(server.address().port)));
