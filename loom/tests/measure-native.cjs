const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const times=[];
for(let i=0;i<20;i++){
  const r=spawnSync(require("electron"),[".","--smoke-test"],{encoding:'utf8',timeout:120000,env:{...process.env,ORDINAL_DETAIL:i===19?"yes":"",ORDINAL_STARTED:String(Date.now())}});
  console.log(r.stdout);
  if(r.status!==0)console.error(r.stderr,r.error);
  assert.equal(r.status,0);
  times.push(Number(r.stdout.match(/HOME_MS=(\d+)/)[1]));
}
times.sort((a,b)=>a-b);
console.log("ORDINAL_LAUNCH",JSON.stringify({n:times.length,median:(times[9]+times[10])/2,p95:times[18]}));
