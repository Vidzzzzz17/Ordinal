// Developer tool. No runtime downloads or browsing data involved.
const fs = require("node:fs");
const path = require("node:path");
const dir = path.join(__dirname, "../shared/filters");
const base = "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/";
async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!response.ok) throw Error(url + " returned " + response.status);
  return response.text();
}
async function main() {
  const [ads, gpl, suffixes] = await Promise.all([
    download(base + "adblock/light.txt"),
    download(base + "LICENSE"),
    download("https://publicsuffix.org/list/public_suffix_list.dat"),
  ]);
  const rules = ads
    .split(/\r?\n/)
    .filter((line) => /^\|\|[a-z0-9.-]+\^$/.test(line));
  if (
    rules.length < 30000 ||
    !rules.includes("||accounts.doubleclick.net^") ||
    !gpl.includes("GNU GENERAL PUBLIC LICENSE") ||
    !suffixes.includes("// ===END PRIVATE DOMAINS===") ||
    !suffixes.includes("\nco.uk\n")
  )
    throw Error("Unexpected filter format. Review before updating.");
  fs.mkdirSync(dir, { recursive: true });
  for (const [file, data] of Object.entries({
    "light.txt": ads,
    "LICENSE-HaGeZi.txt": gpl,
    "public_suffix_list.dat": suffixes,
  }))
    fs.writeFileSync(path.join(dir, file), data);
  console.log(rules.length, ads.slice(0, 800));
}
main();
