import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cron from 'node-cron';
import { Catalog } from './catalog.js';
import { startHttp } from './http.js';
import { Seedbox } from './seedbox.js';
import type { Config } from './types.js';

const rootPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

declare global {
  // TypeScript requires var for a globalThis declaration.
  var config: Config;
}

export async function main() {
  console.log('main begin');
  global.config = JSON.parse(fs.readFileSync(path.join(rootPath, 'config.json'), 'utf8'));

  const catalog: Catalog = new Catalog({
    moviesPath: global.config.moviesLocalPath,
    tvshowsPath: global.config.tvshowsLocalPath,
    rootPath,
  });

  await startHttp(rootPath, catalog);

  await catalog.load();
  catalog.resumeImports();
  // await catalog.updateAll();

  if (global.config.seedboxHost && global.config.seedboxPort) {
    const seedbox: Seedbox = new Seedbox({
      onDownloaded: (download) => catalog.enqueueDownload(download),
      ruTorrentURL: global.config.ruTorrentURL,
      host: global.config.seedboxHost,
      port: global.config.seedboxPort,
      user: global.config.seedboxUser,
      password: global.config.seedboxPassword,
      path: global.config.seedboxPath,
      localPath: global.config.tmpPath,
    });
    catalog.seedbox = seedbox;
    if (catalog.tables.downloads) {
      seedbox.downloadNewFiles(catalog.tables.downloads);
    }
    cron.schedule('*/5 * * * *', () => {
      if (catalog.tables.downloads) {
        seedbox.downloadNewFiles(catalog.tables.downloads);
      }
    });
  }

  console.log('main end');
}

main();
