import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type BrowserWindow, ipcMain } from 'electron';
import type { ConnectionManager } from './connection-manager.js';
import { secureStore } from './secure-store.js';
import { WakeOnLan } from './wake-on-lan.js';

export function setupConnection(win: BrowserWindow, manager: ConnectionManager, local: string, remote: string) {
  const offline = pathToFileURL(join(import.meta.dirname, 'offline.html')).href;
  const wol = new WakeOnLan(new URL(local).hostname, secureStore);
  const contents = win.webContents;
  let busy = false;
  let lastWake = -Infinity;
  function showOffline() {
    if (win.isDestroyed()) return;
    lastWake = -Infinity;
    void win.loadURL(offline).catch(console.error);
  }
  function server(url: string) {
    return [local, remote].some((base) => url.startsWith(base));
  }
  contents.on('did-fail-load', (_, code, _message, url, main) => {
    if (main && code !== -3 && server(url)) showOffline();
  });
  contents.on('did-navigate', (_, url, status) => {
    if (!server(url)) return;
    if ([502, 503, 504].includes(status)) showOffline();
    else if (url.startsWith(local) && status >= 200 && status < 300) void wol.learn().catch(console.warn);
  });
  ipcMain.handle('nas-action', async (event, action) => {
    if (
      event.sender !== contents ||
      event.senderFrame !== contents.mainFrame ||
      event.senderFrame.url !== offline ||
      busy
    )
      return 'busy';
    busy = true;
    try {
      if (action === 'status') {
        const state = await wol.status();
        return typeof state === 'string' ? state : 'ready';
      }
      if (action === 'wake' && performance.now() - lastWake >= 180000) {
        await wol.wake();
        lastWake = performance.now();
        return 'sent';
      }
      if (action === 'retry' || action === 'poll') {
        const url =
          action === 'retry'
            ? await manager.getOptimalServerUrl()
            : (await manager.isServerReachable(local))
              ? local
              : null;
        if (!url) return 'offline';
        if (!win.isDestroyed() && contents.getURL() === offline) {
          setTimeout(() => {
            if (!win.isDestroyed() && contents.getURL() === offline) void win.loadURL(url).catch(console.warn);
          }, 350);
          return 'connected';
        }
      }
      return 'busy';
    } finally {
      busy = false;
    }
  });
  win.once('closed', () => ipcMain.removeHandler('nas-action'));
  return async () => {
    const url = await manager.getOptimalServerUrl();
    if (!url) return showOffline();
    if (!win.isDestroyed()) void win.loadURL(url).catch(console.warn);
  };
}
