import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const exists = async (file) => {
  try { const stat = await fs.promises.stat(file); return stat.isFile(); } catch { return false; }
};
const directory = async (dir) => {
  try { return (await fs.promises.stat(dir)).isDirectory(); } catch { return false; }
};
const profileDirs = async (root) => {
  if (!(await directory(root))) return [];
  const names = await fs.promises.readdir(root, { withFileTypes: true });
  return names.filter((entry) => entry.isDirectory() && (entry.name === "Default" || /^Profile \d+$/.test(entry.name) || entry.name === "Guest Profile"))
    .map((entry) => path.join(root, entry.name));
};
const parseIni = (text) => {
  const sections = [];
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const header = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (header) { current = {}; sections.push({ name: header[1], values: current }); continue; }
    const pair = line.match(/^\s*([^=]+?)\s*=\s*(.*?)\s*$/);
    if (current && pair) current[pair[1]] = pair[2];
  }
  return sections.filter((section) => /^Profile\d+$/.test(section.name)).map(({ values }) => ({
    name: values.Name || values.Path || "Firefox profile",
    path: values.Path || "",
  }));
};

export async function discoverInstalledBrowserProfiles(platform = process.platform, home = os.homedir(), env = process.env) {
  const candidates = [];
  const addChromium = async (browser, roots) => {
    for (const root of roots) {
      for (const profilePath of await profileDirs(root)) {
        const files = [];
        for (const filename of ["Bookmarks", "History", "Preferences"]) {
          const fullPath = path.join(profilePath, filename);
          if (await exists(fullPath)) files.push(fullPath);
        }
        if (files.length) candidates.push({ browser, profileName: path.basename(profilePath), files });
      }
    }
  };
  const addChromiumRoot = async (browser, roots) => {
    for (const root of roots) {
      const files = [];
      for (const filename of ["Bookmarks", "History", "Preferences"]) {
        const fullPath = path.join(root, filename);
        if (await exists(fullPath)) files.push(fullPath);
      }
      if (files.length) candidates.push({ browser, profileName: "Default", files });
    }
  };

  if (platform === "win32") {
    const local = env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    const roaming = env.APPDATA || path.join(home, "AppData", "Roaming");
    await addChromium("Chrome", [path.join(local, "Google", "Chrome", "User Data")]);
    await addChromium("Edge", [path.join(local, "Microsoft", "Edge", "User Data")]);
    await addChromium("Brave", [path.join(local, "BraveSoftware", "Brave-Browser", "User Data")]);
    await addChromium("Arc", [path.join(local, "Packages", "TheBrowserCompany.Arc_ttt1ap7aakyb4", "LocalCache", "Local", "Arc", "User Data"), path.join(local, "Arc", "User Data")]);
    await addChromiumRoot("Opera", [path.join(roaming, "Opera Software", "Opera Stable")]);
    await addChromium("Vivaldi", [path.join(local, "Vivaldi", "User Data")]);
    const firefoxRoots = [path.join(roaming, "Mozilla", "Firefox")];
    await addFirefoxProfiles(candidates, firefoxRoots, home, platform);
  } else if (platform === "darwin") {
    const support = path.join(home, "Library", "Application Support");
    await addChromium("Chrome", [path.join(support, "Google", "Chrome")]);
    await addChromium("Edge", [path.join(support, "Microsoft Edge")]);
    await addChromium("Brave", [path.join(support, "BraveSoftware", "Brave-Browser")]);
    await addChromium("Arc", [path.join(support, "Arc", "User Data"), path.join(support, "Arc")]);
    await addChromiumRoot("Opera", [path.join(support, "com.operasoftware.Opera"), path.join(support, "Opera")]);
    await addChromium("Vivaldi", [path.join(support, "Vivaldi")]);
    await addFirefoxProfiles(candidates, [path.join(support, "Firefox")], home, platform);
  } else {
    const config = env.XDG_CONFIG_HOME || path.join(home, ".config");
    await addChromium("Chrome", [path.join(config, "google-chrome"), path.join(config, "google-chrome-beta")]);
    await addChromium("Edge", [path.join(config, "microsoft-edge"), path.join(config, "microsoft-edge-beta")]);
    await addChromium("Brave", [path.join(config, "BraveSoftware", "Brave-Browser")]);
    await addChromium("Arc", [path.join(config, "Arc", "User Data"), path.join(config, "arc")]);
    await addChromiumRoot("Opera", [path.join(config, "opera")]);
    await addChromium("Vivaldi", [path.join(config, "vivaldi")]);
    await addFirefoxProfiles(candidates, [path.join(home, ".mozilla", "firefox")], home, platform);
  }
  return candidates;
}

async function addFirefoxProfiles(candidates, roots, home, platform) {
  for (const root of roots) {
    const iniPath = path.join(root, "profiles.ini");
    let profiles = [];
    try {
      const text = await fs.promises.readFile(iniPath, "utf8");
      profiles = parseIni(text).map((profile) => ({
        ...profile,
        path: path.isAbsolute(profile.path) ? profile.path : path.resolve(root, profile.path),
      }));
    } catch { /* Firefox may use only the default profile directory. */ }
    if (!profiles.length && await directory(path.join(root, "Profiles"))) {
      const dirs = await fs.promises.readdir(path.join(root, "Profiles"), { withFileTypes: true });
      profiles = dirs.filter((entry) => entry.isDirectory()).map((entry) => ({ name: entry.name, path: path.join(root, "Profiles", entry.name) }));
    }
    for (const profile of profiles) {
      const db = path.join(profile.path, "places.sqlite");
      if (await exists(db)) {
        const files = [db];
        const prefs = path.join(profile.path, "prefs.js");
        if (await exists(prefs)) files.push(prefs);
        candidates.push({ browser: "Firefox", profileName: profile.name, files });
      }
    }
  }
}