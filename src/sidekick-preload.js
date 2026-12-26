'use strict';
// Only a single inbound line. No bridge for commands, files or settings.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('sidekick', {
  receive: (show) => ipcRenderer.once('sidekick:line', (_event, line) => show(line)),
});
