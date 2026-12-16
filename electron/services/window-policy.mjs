export const WEB_PARTITION = "persist:loom";

const PRIVATE_CHANNELS = new Set([
  "window:minimize", "window:toggleMaximize", "window:close", "window:isMaximized",
  "window:newPrivate", "app:info", "settings:get",
]);

export function mayUseBridge(channel, { privateMode, topFrame, trustedPage }) {
  return topFrame && trustedPage && (!privateMode || PRIVATE_CHANNELS.has(channel));
}

export function isAllowedGuest(expectedPartition, params) {
  if (params.partition !== expectedPartition) return false;
  if (params.src === "about:blank") return true;
  try {
    const url = new URL(params.src);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function privatePreferences({ theme, searchEngine, version }) {
  return {
    theme, searchEngine, version, provider: "ollama", model: "",
    ollamaUrl: "", sidebarOpen: false, sidebarWidth: 360, bubbleEnabled: false,
    skills: [], onboarded: true, openrouterKeySet: false, gatewayKeySet: false,
  };
}
