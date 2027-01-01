'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nbDesktop', {
  isElectron: true,
  appVersion: '3.8.0',
  platform: process.platform,
  toggleFullscreen: () => ipcRenderer.invoke('nb:toggle-fullscreen'),
  savePhotoPng: (dataUrl, suggestedName) =>
    ipcRenderer.invoke('nb:save-photo-png', dataUrl, suggestedName),
  openExternal: (url) => ipcRenderer.invoke('nb:open-external', url),
});
