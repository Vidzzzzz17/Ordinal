"use strict";
// Discover only known Chromium bookmark files. Never read profile preferences,
// history, cookies or credentials; no profile paths are exposed to the renderer.
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const Migration = require("../ui/migration.js");
const LIMIT = 6_000_000;
const MAX_PROFILES = 128;
const BROWSERS = [
  ["Chrome", "LOCALAPPDATA", ["Google","Chrome","User Data"]],
  ["Edge", "LOCALAPPDATA", ["Microsoft","Edge","User Data"]],
  ["Brave", "LOCALAPPDATA", ["BraveSoftware","Brave-Browser","User Data"]],
  ["Vivaldi", "LOCALAPPDATA", ["Vivaldi","User Data"]],
  ["Chromium", "LOCALAPPDATA", ["Chromium","User Data"]],
  ["Opera", "APPDATA", ["Opera Software","Opera Stable"], true],
  ["Opera GX", "APPDATA", ["Opera Software","Opera GX Stable"], true],
];

function createBookmarkSources({ platform = process.platform, env = process.env } = {}) {
  let entries = new Map();
  let generation = 0;
  const samePath = (a,b) => {
    const x = path.resolve(a), y = path.resolve(b);
    return platform === "win32" ? x.toLowerCase() === y.toLowerCase() : x === y;
  };
  async function verify(row) {
    const base = await fs.promises.realpath(row.base);
    const root = path.join(row.base,...row.relative);
    const actualRoot = await fs.promises.realpath(root);
    if (!samePath(actualRoot,path.join(base,...row.relative))) throw Error("Profile moved or is a linked folder.");
    const directory = row.profile ? path.join(root,row.profile) : root;
    const folder = await fs.promises.lstat(directory);
    if (!folder.isDirectory() || folder.isSymbolicLink() ||
        !samePath(await fs.promises.realpath(directory), row.profile ? path.join(actualRoot,row.profile) : actualRoot))
      throw Error("Profile moved or is a linked folder.");
    const file = path.join(directory,"Bookmarks");
    const stat = await fs.promises.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() ||
        !samePath(await fs.promises.realpath(file), path.join(actualRoot,row.profile,"Bookmarks")))
      throw Error("Bookmark file moved or is a linked file.");
    return {file,stat};
  }
  async function list() {
    const request = ++generation;
    entries = new Map();
    if (platform !== "win32") return {supported:false,profiles:[]};
    const found = new Map();
    for (const [browser,key,relative,single] of BROWSERS) {
      const base = env[key];
      if (!base || !path.isAbsolute(base)) continue;
      let names;
      if (single) names = [""];
      else {
        try {
          const root = path.join(base,...relative);
          const actualBase = await fs.promises.realpath(base);
          if (!samePath(await fs.promises.realpath(root),path.join(actualBase,...relative))) continue;
          names = (await fs.promises.readdir(root,{withFileTypes:true}))
            .filter(d=>d.isDirectory()&&!d.isSymbolicLink()&&/^(Default|Profile [0-9]+)$/.test(d.name))
            .map(d=>d.name).sort((a,b)=>a==="Default"?-1:b==="Default"?1:a.localeCompare(b,undefined,{numeric:true}))
            .slice(0,MAX_PROFILES);
        } catch { continue; }
      }
      for (const profile of names) {
        if (found.size >= MAX_PROFILES) break;
        const row = {base,relative,profile,browser};
        try {
          const {stat} = await verify(row);
          const id = randomUUID();
          found.set(id,{...row,label:browser + " · " + (profile === "Default" || !profile ? "Default profile" : profile),
            size:stat.size});
        } catch {} // Missing, unreadable, or linked files are not candidates.
      }
      if (found.size >= MAX_PROFILES) break;
    }
    if (request !== generation) return {error:"Scan replaced. Scan again."};
    entries = found;
    return {supported:true,profiles:[...found].map(([id,r])=>({id,label:r.label,size:r.size})),
      limited:found.size >= MAX_PROFILES};
  }
  function sameFile(a,b) {
    return a.isFile() && b.isFile() && a.dev===b.dev && a.ino===b.ino && a.size===b.size && a.mtimeMs===b.mtimeMs;
  }
  async function read(id, existing) {
    if (typeof id !== "string" || !entries.has(id)) return {error:"Select a detected browser profile first."};
    const row = entries.get(id);
    try {
      const {file,stat} = await verify(row);
      if (stat.size > LIMIT) return {error:"This bookmark file is over 6 MB. Export a smaller selection, then choose the export file."};
      const handle = await fs.promises.open(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
      let text;
      try {
        const current = await handle.stat();
        if (!sameFile(stat,current) || current.size > LIMIT) return {error:"Bookmarks changed while opening. Try preview again."};
        const buffer = Buffer.alloc(current.size + 1);
        let length = 0;
        while (length < buffer.length) {
          const {bytesRead} = await handle.read(buffer,length,buffer.length-length,length);
          if (!bytesRead) break;
          length += bytesRead;
        }
        if (length !== current.size || !sameFile(current,await handle.stat()))
          return {error:"Bookmarks changed while opening. Try preview again."};
        text = new TextDecoder("utf-8",{fatal:true}).decode(buffer.subarray(0,length));
      } finally { await handle.close(); }
      // Return normalized preview rows only; don't expose raw profile data.
      if (!text.trim().startsWith("{")) return {error:"This profile does not contain a Chromium bookmark JSON file."};
      return {plan:Migration.parse(text,existing),source:row.label};
    } catch {
      return {error:"Couldn’t read this profile’s bookmarks. Try again, or use a bookmark export file."};
    }
  }
  return {list,read};
}
module.exports = {createBookmarkSources};
