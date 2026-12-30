import { configDir } from './prepare-mpv';
import { spawn } from 'child_process';
import { MpvApi } from './mpv-api';
import { ctx } from './context';

export function handleMpvUri(uri: string, basicLogin: string, basicPassword: string, executeJavaScript: (js: string) => void): Promise<void> {
  const regex = /mpv(s?):\/\/(.*)\?pos=(\d*)(&hasSrt)?/;
  const match = regex.exec(uri);

  if (match) {
    if (ctx.mpvBusy === 'updating') {
      executeJavaScript('window.alert("Mise à jour de MPV en cours. Réessayez dans quelques instants.");');
      return Promise.resolve();
    }
    if (ctx.mpvBusy) {
      executeJavaScript('window._playerAlreadyRunning(); console.log("MPV is already launched");');
      return Promise.resolve();
    }

    const url = 'http' + match[1] + '://' + match[2];
    const position = match[3].length > 0 ? parseInt(match[3], 10) : -1;
    const srtUrl = match[4]?.length > 0 ? url + '.srt' : '';

    console.log('url = ' + url);
    console.log('position = ' + position);

    const args = [
      ...(process.platform === 'win32' ? ['--config-dir=' + configDir] : []),
      '--http-header-fields=Authorization: Basic ' + Buffer.from(basicLogin + ':' + basicPassword).toString('base64'),
      ...(position > -1 ? ['--start=' + position] : []),
      ...(srtUrl ? ['--sub-file=' + srtUrl] : []),
      '--input-ipc-server=' + ctx.mpvIpcSocket,
      url,
    ];

    try {
      const proc = spawn(ctx.mpvPath, args, { stdio: 'ignore', windowsHide: true });
      proc.on('error', error => console.error('mpv', error));
      ctx.mpvBusy = 'playing';

      new MpvApi((position) => {
        // Utilisez le mécanisme approprié pour mettre à jour votre webView
        executeJavaScript(`window._setPosition(${position});`);
      });

      // Attendre que le processus se termine
      return new Promise<void>((resolve) => {
        proc.on('close', (code) => {
          ctx.mpvBusy = undefined;
          executeJavaScript(`window._exited(); console.log("exited with code ${code}");`);
          resolve();
        });
      });
    } catch (error) {
      console.error('Error spawning mpv:', error);
      return Promise.resolve();
    }
  }
}
