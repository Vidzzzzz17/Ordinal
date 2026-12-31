const { build } = require("../package.json");

// An installed per-user NSIS app avoids unpacking the entire Chromium bundle
// on every launch. Keep the existing preview identity/profile; the stable
// Ordinal installation and browsing data remain separate.
module.exports = {
  ...build,
  appId: "app.loom.browser.workspacepreview",
  productName: "Ordinal Workspace Preview",
  directories: { ...build.directories, output: "release-workspace-preview" },
  extraMetadata: { version: "0.7.0-preview", ordinalChannel: "workspace-preview" },
  ...(require("node:fs").existsSync(require("node:path").join(__dirname,"../companion/Substrate-Search.exe")) ? {extraResources:[{from:"companion/Substrate-Search.exe",to:"Substrate-Search.exe"}]} : {}),
  win: { ...build.win, target: [{target:"nsis",arch:["x64"]}] },
  nsis: {
    artifactName: "Ordinal-Workspace-Preview-Windows-0.7.0-Setup.exe",
    oneClick: false, perMachine: false, allowElevation: false,
    allowToChangeInstallationDirectory: true, deleteAppDataOnUninstall: false,
    createDesktopShortcut: true, createStartMenuShortcut: true,
    runAfterFinish: true,
  },
  // The packager configuration itself is not part of the runtime.
  files: [...build.files, "!desktop/workspace-preview.config.cjs"],
};
