'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopWindow', {
  isFullscreen() {
    return ipcRenderer.invoke('window:is-fullscreen');
  },
  toggleFullscreen() {
    return ipcRenderer.invoke('window:toggle-fullscreen');
  },
  quitGame() {
    return ipcRenderer.invoke('app:quit');
  },
  resizeContent(width, height) {
    return ipcRenderer.invoke('window:resize-content', width, height);
  },
  onFullscreenChange(callback) {
    const listener = (_event, active) => callback(!!active);
    ipcRenderer.on('window:fullscreen-changed', listener);
    return () => ipcRenderer.removeListener('window:fullscreen-changed', listener);
  },
});
