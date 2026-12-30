import { app, ipcMain } from 'electron';
import axios from 'axios';
import { prepareMpv } from './prepare-mpv';

import { ctx } from './context';
import { createWindow } from './main-window';
import { setupAutoUpdater, checkForUpdates, getPendingVersion, updateAndRestart } from './auto-updater';
import { ConnectionManager } from './connection-manager';
import { setupDownloadHandler } from './download-handler';
import { setupBasicAuthHeaders } from './basic-auth-headers';
import { loadAuthConfig } from './auth';
import { setupFrameHandler } from './frame-handler';
import { setupCode401Handler } from './code-401-handler';
import { setupWindowStatePersistence } from './window-state-persistence';
import { setupProtocolsHandler } from './protocols-handler';

ipcMain.handle('get-auth', () => ctx.auth);
let publication: Promise<string | undefined> | undefined;
ipcMain.handle('get-client-info', async () => {
  const version = app.getVersion();
  publication ??= axios.get('https://api.github.com/repos/max-collomb/jellyplay/releases/tags/v' + version, { timeout: 5000 })
    .then(({ data }) => data.published_at as string)
    .catch(() => undefined);
  return { version, published: await publication };
});
ipcMain.handle('check-for-updates', checkForUpdates);
ipcMain.handle('get-pending-version', getPendingVersion);
ipcMain.handle('update-and-restart', updateAndRestart);

const urls = ['http://127.0.0.1:3000/*', 'http://192.168.0.99:3000/*', 'http://nas.colors.ovh:3000/*', 'https://jellyplay.synology.me:37230/*'];
const connectionManager = new ConnectionManager(
  'http://192.168.0.99:3000/frontend/', // localAddress
  'https://jellyplay.synology.me:37230/frontend/', // publicAddress
);

if (process.platform === 'win32') {
  if (!app.requestSingleInstanceLock()) app.exit();
  ctx.mpvIpcSocket = '\\\\.\\pipe\\mpvsocket';
} else {
  // Linux : on utilise le mpv installé sur la machine
  ctx.mpvPath = 'mpv';
  ctx.mpvIpcSocket = '/tmp/mpvsocket';
}

// Créer la fenêtre principale lorsque Electron est prêt
app.whenReady().then(async () => {
  if (process.platform === 'win32') {
    const installing = () => {};
    app.on('window-all-closed', installing);
    const executable = await prepareMpv();
    app.off('window-all-closed', installing);
    if (!executable) return app.quit();
    ctx.mpvPath = executable;
  }
  // Si pas d'authentification, on quitte immédiatement
  await loadAuthConfig();
  if (!ctx.auth) return;

  const url = app.isPackaged
    ? await connectionManager.getOptimalServerUrl() // 'https://jellyplay.synology.me:37230/frontend/'
    : 'http://127.0.0.1:3000/frontend/';
  const mainWindow = await createWindow(url);
  setupWindowStatePersistence(mainWindow);
  setupProtocolsHandler(mainWindow);
  setupDownloadHandler(mainWindow);
  setupFrameHandler(mainWindow);
  setupCode401Handler(mainWindow);
  setupAutoUpdater(mainWindow);
  setupBasicAuthHeaders(urls);

  // mode debug
  if (!app.isPackaged) {
    mainWindow.title += ' - unpackaged';
    mainWindow.webContents.openDevTools();
  }
});
