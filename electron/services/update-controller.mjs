const SUPPORTED_PLATFORMS = new Set(["win32", "darwin"]);
const MAX_ERROR_LENGTH = 240;

export function createUpdateController({
  updater,
  appVersion,
  platform,
  isPackaged,
  publish = () => {},
}) {
  const supported = Boolean(isPackaged) && SUPPORTED_PLATFORMS.has(platform);
  let inFlightCheck = null;
  let state = {
    status: supported ? "idle" : "unavailable",
    currentVersion: String(appVersion ?? "0.0.0"),
    availableVersion: null,
    percent: 0,
    message: supported
      ? "Ordinal checks for updates automatically."
      : "Automatic updates are available in installed Windows and macOS builds.",
  };

  const emit = (patch) => {
    state = { ...state, ...patch };
    publish({ ...state });
    return { ...state };
  };
  const errorMessage = (error) =>
    String(error?.message ?? error ?? "Unknown update error").slice(0, MAX_ERROR_LENGTH);

  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.allowPrerelease = false;
  updater.allowDowngrade = false;

  updater.on("checking-for-update", () => {
    emit({ status: "checking", percent: 0, message: "Checking for a newer version…" });
  });
  updater.on("update-available", (info = {}) => {
    emit({
      status: "downloading",
      availableVersion: info.version ?? null,
      percent: 0,
      message: info.version
        ? `Ordinal ${info.version} is available. Downloading in the background…`
        : "An update is available. Downloading in the background…",
    });
  });
  updater.on("update-not-available", () => {
    emit({
      status: "current",
      availableVersion: null,
      percent: 0,
      message: "You're using the latest version of Ordinal.",
    });
  });
  updater.on("download-progress", (progress = {}) => {
    const percent = Number.isFinite(progress.percent)
      ? Math.max(0, Math.min(100, Math.round(progress.percent)))
      : 0;
    emit({ status: "downloading", percent, message: `Downloading update… ${percent}%` });
  });
  updater.on("update-downloaded", (info = {}) => {
    emit({
      status: "downloaded",
      availableVersion: info.version ?? state.availableVersion,
      percent: 100,
      message: info.version
        ? `Ordinal ${info.version} is ready. Restart to install the update.`
        : "An update is ready. Restart to install the update.",
    });
  });
  updater.on("update-cancelled", () => {
    emit({
      status: "error",
      percent: 0,
      message: "The update download was cancelled. Check again to retry.",
    });
  });
  updater.on("error", (error) => {
    emit({ status: "error", message: errorMessage(error) });
  });

  async function check() {
    if (!supported) {
      return emit({
        status: "unavailable",
        message: "Automatic updates are available in installed Windows and macOS builds.",
      });
    }
    if (inFlightCheck) return inFlightCheck;
    if (state.status === "downloading" || state.status === "downloaded") return { ...state };

    emit({ status: "checking", percent: 0, message: "Checking for a newer version…" });
    inFlightCheck = (async () => {
      try {
        await updater.checkForUpdates();
      } catch (error) {
        emit({ status: "error", message: errorMessage(error) });
      } finally {
        inFlightCheck = null;
      }
      return { ...state };
    })();
    return inFlightCheck;
  }

  function install() {
    if (!supported || state.status !== "downloaded") {
      throw new Error("There is no downloaded update ready to install.");
    }
    updater.quitAndInstall(false, true);
    return true;
  }

  return {
    check,
    install,
    getState: () => ({ ...state }),
    isSupported: () => supported,
  };
}
