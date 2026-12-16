const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('desktop', (action, data, file) =>
  ipcRenderer.invoke('vortex', action, data, file),
)
