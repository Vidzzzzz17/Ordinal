const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("loom", {
  call: (action, payload) => ipcRenderer.invoke("loom", action, payload),
  subscribe: (callback) => {
    ipcRenderer.on("state", (_, state) => callback(state));
  },
  onFocusAddress: (callback) => {
    ipcRenderer.on("focus-address", (_, key) => callback(key));
  },
});
