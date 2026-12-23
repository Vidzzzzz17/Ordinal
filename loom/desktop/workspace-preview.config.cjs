const { build } = require("../package.json");

module.exports = {
  ...build,
  appId: "app.loom.browser.workspacepreview",
  productName: "Ordinal Workspace Preview",
  directories: { ...build.directories, output: "release-workspace-preview" },
  extraMetadata: { version: "0.6.1-preview", ordinalChannel: "workspace-preview" },
  ...(require("node:fs").existsSync(require("node:path").join(__dirname,"../companion/Substrate-Search.exe")) ? {extraResources:[{from:"companion/Substrate-Search.exe",to:"Substrate-Search.exe"}]} : {}),
  portable: { artifactName: "Ordinal-Workspace-Preview-Windows-0.6.1.exe" },
  // The packager configuration itself is not part of the runtime.
  files: [...build.files, "!desktop/workspace-preview.config.cjs"],
};
