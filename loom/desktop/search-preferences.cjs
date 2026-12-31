const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const { validEngine } = require("../shared/navigation.cjs");

function normalize(value) {
  const previous = validEngine(value?.webProvider) ? value.webProvider : "duckduckgo";
  const provider = value?.provider === "substrate" ? "substrate" : validEngine(value?.provider) ? value.provider : previous;
  return { provider, webProvider: provider === "substrate" ? previous : provider };
}
function readSearchPreferences(file) {
  try {
    if (fs.statSync(file).size > 8192) return normalize(null);
    return normalize(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch { return normalize(null); }
}
function selectSearchPreference(file, current, provider, allowLocal) {
  if (!validEngine(provider) && !(allowLocal && provider === "substrate")) throw Error("Choose an available search engine.");
  const next = normalize({provider, webProvider:current.webProvider});
  const tmp=file+"."+randomUUID()+".tmp";
  try {
    fs.writeFileSync(tmp, JSON.stringify(next), {flag:"wx",mode:0o600});
    fs.renameSync(tmp,file);
    return next;
  } catch {
    try { fs.rmSync(tmp,{force:true}); } catch {}
    throw Error("Couldn’t save the search engine. Your previous choice is unchanged.");
  }
}
module.exports={normalize,readSearchPreferences,selectSearchPreference};
