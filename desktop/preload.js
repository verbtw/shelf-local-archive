const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("shelfDesktop", {
  platform: process.platform,
  canTrash: true,
  selectDirectory: () => ipcRenderer.invoke("shelf:select-directory"),
  onChooseDirectory: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("shelf:choose-directory", listener);
    return () => ipcRenderer.removeListener("shelf:choose-directory", listener);
  }
});
