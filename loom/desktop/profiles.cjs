// Separate local browsing identities; a profile is not a separate OS account.
const fs = require("node:fs");
const path = require("node:path");
const {randomUUID} = require("node:crypto");
const DEFAULT = Object.freeze({id:"default", name:"Personal"});
const MAX = 8;
const validId = id => typeof id === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
function nameOf(value) {
  if (typeof value !== "string") throw Error("Enter a profile name.");
  const name = value.trim().normalize("NFC");
  if (!name || name.length>40 || /[\p{C}\u2028\u2029]/u.test(name)) throw Error("Use a name of 1–40 visible characters.");
  return name;
}
function openProfiles(root) {
  const manifest=path.join(root,"ordinal-profiles.json");
  function list() {
    let raw;
    try {
      if(fs.statSync(manifest).size>16384) throw Error("Profile list exceeds its limit.");
      raw=JSON.parse(fs.readFileSync(manifest,"utf8"));
    } catch(e) {
      if(e.code==="ENOENT")return [{...DEFAULT}];
      throw Error("Profile list could not be read; existing data was not changed.");
    }
    if(!Array.isArray(raw)||raw.length>=MAX)throw Error("Invalid profile list.");
    const ids=new Set(), names=new Set([DEFAULT.name.toLowerCase()]);
    return [{...DEFAULT},...raw.map(item=>{
      const name=nameOf(item?.name);
      if(!validId(item?.id)||ids.has(item.id)||names.has(name.toLowerCase()))throw Error("Invalid profile list.");
      ids.add(item.id);names.add(name.toLowerCase());return {id:item.id,name};
    })];
  }
  function lookup(id) {
    if(id==="default")return {...DEFAULT};
    if(!validId(id))throw Error("Unknown profile.");
    const item=list().find(row=>row.id===id);
    if(!item)throw Error("Unknown profile.");
    return item;
  }
  function write(items){
    const tmp=manifest+"."+randomUUID()+".tmp";
    try{
      fs.writeFileSync(tmp,JSON.stringify(items),{flag:"wx",mode:0o600});
      fs.renameSync(tmp,manifest);
    }catch(e){try{fs.rmSync(tmp,{force:true});}catch{}throw Error("Could not save the profile list.");}
  }
  function create(value) {
    const items=list(),name=nameOf(value);
    if(items.length>=MAX)throw Error("Up to eight local profiles are supported.");
    if(items.some(row=>row.name.toLowerCase()===name.toLowerCase()))throw Error("That profile name is already in use.");
    const item={id:randomUUID(),name};
    write([...items.slice(1),item]);return item;
  }
  function rename(id,value){
    const item=lookup(id);if(id==="default")throw Error("Personal is the original profile.");
    const name=nameOf(value),items=list();
    if(items.some(row=>row.id!==id&&row.name.toLowerCase()===name.toLowerCase()))throw Error("That profile name is already in use.");
    const changed={...item,name};write(items.slice(1).map(row=>row.id===id?changed:row));return changed;
  }
  function location(id){
    lookup(id);
    if(id==="default")return {directory:root,webPartition:"persist:loom",shellPartition:null};
    const directory=path.join(root,"browser-profiles",id);
    fs.mkdirSync(directory,{recursive:true});
    return {directory,webPartition:"persist:ordinal-web-"+id,shellPartition:"persist:ordinal-shell-"+id};
  }
  return {list,lookup,create,rename,location};
}
module.exports={openProfiles,nameOf,MAX};
