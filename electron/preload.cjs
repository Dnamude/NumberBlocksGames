'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nbDesktop', {
  isElectron: true,
  platform: process.platform,
  toggleFullscreen: () => ipcRenderer.invoke('nb:toggle-fullscreen'),
  savePhotoPng: (dataUrl, suggestedName) =>
    ipcRenderer.invoke('nb:save-photo-png', dataUrl, suggestedName),
  openExternal: (url) => ipcRenderer.invoke('nb:open-external', url),
});
