import assert from 'node:assert/strict';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import Store from 'electron-store';
import { storeConfig } from '../dist/store-config.js';

test('electron-store 8 credentials and window state survive upgrade', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'jp-store-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await copyFile(new URL('./auth-v8.bin', import.meta.url), join(cwd, 'auth-config.json'));
  const store = new Store({ ...storeConfig, cwd });
  assert.deepEqual(store.get('auth'), { username: 'demo', password: 'fake' });
  assert.deepEqual(store.get('windowState'), { x: 1, y: 2, width: 900, height: 600, isMaximized: false });
});
