import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createUpdateController } from "../electron/services/update-controller.mjs";

function fakeUpdater() {
  const updater = new EventEmitter();
  updater.checkCalls = 0;
  updater.installCalls = [];
  updater.checkResult = Promise.resolve();
  updater.checkForUpdates = () => {
    updater.checkCalls += 1;
    return updater.checkResult;
  };
  updater.quitAndInstall = (...args) => updater.installCalls.push(args);
  return updater;
}

const winUpdater = fakeUpdater();
const published = [];
const win = createUpdateController({
  updater: winUpdater,
  appVersion: "0.2.0",
  platform: "win32",
  isPackaged: true,
  publish: (state) => published.push(state),
});

assert.equal(win.isSupported(), true);
assert.equal(win.getState().status, "idle");
assert.equal(winUpdater.autoDownload, true);
assert.equal(winUpdater.autoInstallOnAppQuit, true);
assert.equal(winUpdater.allowPrerelease, false);
assert.equal(winUpdater.allowDowngrade, false);
assert.throws(() => win.install(), /no downloaded update/i);

let finishCheck;
winUpdater.checkResult = new Promise((resolve) => { finishCheck = resolve; });
const firstCheck = win.check();
const secondCheck = win.check();
assert.equal(winUpdater.checkCalls, 1, "concurrent checks must be coalesced");
finishCheck();
await Promise.all([firstCheck, secondCheck]);
assert.equal(win.getState().status, "checking");

winUpdater.emit("checking-for-update");
assert.equal(win.getState().status, "checking");
winUpdater.emit("update-available", { version: "0.3.0" });
assert.equal(win.getState().status, "downloading");
assert.equal(win.getState().availableVersion, "0.3.0");
await win.check();
assert.equal(winUpdater.checkCalls, 1, "do not start another check while an update is downloading");
winUpdater.emit("download-progress", { percent: 42.6 });
assert.equal(win.getState().percent, 43);
winUpdater.emit("download-progress", { percent: 140 });
assert.equal(win.getState().percent, 100);
winUpdater.emit("update-downloaded", { version: "0.3.0" });
assert.equal(win.getState().status, "downloaded");
assert.equal(win.getState().percent, 100);
assert.equal(win.install(), true);
assert.deepEqual(winUpdater.installCalls, [[false, true]]);

const macUpdater = fakeUpdater();
const mac = createUpdateController({
  updater: macUpdater,
  appVersion: "0.2.0",
  platform: "darwin",
  isPackaged: true,
});
await mac.check();
assert.equal(macUpdater.checkCalls, 1, "packaged macOS builds must check for updates");
macUpdater.emit("update-not-available");
assert.equal(mac.getState().status, "current");
assert.equal(mac.getState().availableVersion, null);

const unsupportedUpdater = fakeUpdater();
const unsupported = createUpdateController({
  updater: unsupportedUpdater,
  appVersion: "0.2.0",
  platform: "linux",
  isPackaged: true,
});
assert.equal(unsupported.getState().status, "unavailable");
await unsupported.check();
assert.equal(unsupportedUpdater.checkCalls, 0, "unsupported platforms must not contact the update provider");

const unpackagedUpdater = fakeUpdater();
const unpackaged = createUpdateController({
  updater: unpackagedUpdater,
  appVersion: "0.2.0",
  platform: "win32",
  isPackaged: false,
});
assert.equal(unpackaged.isSupported(), false);
await unpackaged.check();
assert.equal(unpackagedUpdater.checkCalls, 0, "development builds must not check for production updates");

const failingUpdater = fakeUpdater();
failingUpdater.checkForUpdates = async () => { throw new Error("network unavailable"); };
const failing = createUpdateController({
  updater: failingUpdater,
  appVersion: "0.2.0",
  platform: "win32",
  isPackaged: true,
});
await failing.check();
assert.equal(failing.getState().status, "error");
assert.match(failing.getState().message, /network unavailable/);
failingUpdater.emit("update-cancelled");
assert.equal(failing.getState().status, "error");
assert.match(failing.getState().message, /cancelled/i);
failingUpdater.emit("error", new Error("x".repeat(400)));
assert.equal(failing.getState().message.length, 240);

assert.ok(published.length >= 4, "state changes should be broadcast to renderer subscribers");
console.log("AUTOMATIC UPDATE CONTROLLER REGRESSION TESTS OK");
