const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("loom", {
  onPageDraft: (callback) => ipcRenderer.on("page-draft",(_,value)=>callback(value)),
  onFind: (callback) => { ipcRenderer.on("find-result", (_, result) => callback(result)); },
  call: (action, payload) => ipcRenderer.invoke("loom", action, payload),
  subscribe: (callback) => {
    ipcRenderer.on("state", (_, state) => callback(state));
  },
  onFocusAddress: (callback) => {
    ipcRenderer.on("focus-address", (_, key) => callback(key));
  },
});
