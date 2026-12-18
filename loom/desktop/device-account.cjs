"use strict";
const VERIFY="https://github.com/login/device";
const clientId=value=>typeof value==="string"&&/^[A-Za-z0-9_]{8,100}$/.test(value)?value:null;
async function json(url,options){
 const response=await fetch(url,{...options,redirect:"error",signal:AbortSignal.timeout(15000),
  headers:{Accept:"application/json","User-Agent":"Ordinal-OAuth",...options.headers}});
 if(!response.ok)throw Error("GitHub unavailable");
 return response.json();
}
class DeviceAccount{
 constructor(id,request=json,now=Date.now){this.id=clientId(id);this.request=request;this.now=now;this.pending=null;this.account=null;this.busy=false;}
 status(){let p=this.pending;if(p&&this.now()>=p.expire)this.pending=p=null;return {configured:!!this.id,account:this.account,pending:p?{code:p.code,wait:Math.max(0,Math.ceil((p.next-this.now())/1000))}:null};}
 async post(url,data){return this.request(url,{method:"POST",body:new URLSearchParams(data)});}
 async start(){
  if(!this.id||this.busy||this.pending)throw Error("Configure GitHub OAuth, or cancel the pending request first.");
  this.busy=true;
  try{let d=await this.post("https://github.com/login/device/code",{client_id:this.id,scope:""});
   if(d.verification_uri!==VERIFY||typeof d.device_code!=="string"||d.device_code.length>1000||!/^\w{4}-\w{4}$/.test(d.user_code)||!Number.isInteger(d.expires_in)||d.expires_in<1||d.expires_in>900||!Number.isInteger(d.interval)||d.interval<1||d.interval>60)throw Error("Invalid device challenge");
   const now=this.now();this.pending={device:d.device_code,code:d.user_code,expire:now+d.expires_in*1000,interval:d.interval,next:now+d.interval*1000};return this.status();
  }finally{this.busy=false;}
 }
 cancel(){if(this.busy)throw Error("Request in progress");this.pending=null;return this.status();}
 signOut(){this.cancel();this.account=null;return this.status();}
 async poll(){
  if(this.busy)throw Error("Request in progress");this.status();let p=this.pending;if(!p)throw Error("No pending sign-in");
  if(this.now()<p.next)return this.status();
  this.busy=true;
  try{
   p.next=this.now()+p.interval*1000;
   let d=await this.post("https://github.com/login/oauth/access_token",{client_id:this.id,device_code:p.device,grant_type:"urn:ietf:params:oauth:grant-type:device_code"});
   if(d.error==="authorization_pending")return this.status();
   if(d.error==="slow_down"){p.interval+=5;p.next=this.now()+p.interval*1000;return this.status();}
   this.pending=null;
   if(this.now()>=p.expire||d.error||typeof d.access_token!=="string"||!d.access_token||d.access_token.length>4096)throw Error("GitHub authorization not completed");
   let u=await this.request("https://api.github.com/user",{headers:{Authorization:"Bearer "+d.access_token}});
   if(!Number.isSafeInteger(u.id)||u.id<1||typeof u.login!=="string"||!/^[-a-zA-Z0-9_]{1,100}$/.test(u.login))throw Error("Invalid GitHub identity");
   this.account={login:u.login,id:u.id};return this.status();
  }finally{this.busy=false;}
 }
}
module.exports={DeviceAccount,VERIFY};
