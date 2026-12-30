import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import axios from 'axios';
import { eligible, MpvUpdater } from '../dist/mpv-updater.js';

const now = Date.now();
const release = (hours) => ({
  published_at: new Date(now - hours * 3600000).toISOString(),
  assets: [
    {
      name: 'mpv-x86_64-20261210-git-afd386480c.7z',
      browser_download_url: 'https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/test/mpv.7z',
      digest: `sha256:${'0'.repeat(64)}`,
    },
  ],
});

test('strict 72h cutoff and compatible releases', () => {
  const candidates = eligible(
    [
      release(71),
      release(72),
      release(80),
      release(73),
      { ...release(74), prerelease: true },
      { ...release(75), draft: true },
    ],
    now,
  );
  assert.deepEqual(
    candidates.map((a) => a.published),
    [73, 80].map((h) => now - h * 3600000),
  );
});

test('installation, deferred update, recovery and corrupt download', async (t) => {
  let time = now;
  t.mock.method(Date, 'now', () => time);
  const root = await fs.mkdtemp(join(tmpdir(), 'mpv test '));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const updater = new MpvUpdater(root, '');
  t.mock.method(updater, 'verify', (dir) => fs.access(join(dir, 'mpv.exe')));
  async function stage(published) {
    const dir = join(root, 'pending');
    await fs.mkdir(dir);
    await fs.writeFile(join(dir, 'version.json'), JSON.stringify({ published }));
    await fs.writeFile(join(dir, 'mpv.exe'), String(published));
  }
  assert.equal(await updater.activate(), 0);
  await stage(1);
  assert.equal(await updater.activate(), 1);
  await stage(2);
  assert.equal(await updater.pendingVersion(1), 2);
  const verify = updater.verify;
  updater.verify = async (dir) => {
    if (dir === join(root, 'current') && (await fs.readFile(updater.executable, 'utf8')) === '2') {
      throw new Error('MPV indisponible');
    }
    await verify(dir);
  };
  assert.equal(await updater.activate(), 1);
  assert.equal(await updater.pendingVersion(1), 2);
  assert.equal(await fs.readFile(updater.executable, 'utf8'), '1');
  updater.verify = verify;
  assert.equal(await updater.activate(), 2);
  assert.equal(await updater.pendingVersion(2), 0);
  await fs.rename(join(root, 'current'), join(root, 'interrupted'));
  assert.equal(await updater.activate(), 1);
  const get = t.mock.method(axios, 'get', async (url) => ({
    data: url.includes('api.github') ? [release(80)] : Readable.from([Buffer.from('bad')]),
  }));
  time += 7 * 86400000;
  await updater.check(1);
  assert.equal(get.mock.callCount(), 0);
  time++;
  await assert.rejects(updater.check(1), /SHA-256/);
  await new MpvUpdater(root, '').check(1);
  assert.equal(get.mock.callCount(), 2);
  assert.equal(await updater.activate(), 1);
});

test('existing installation without history checks once a week even when up to date', async (t) => {
  const root = await fs.mkdtemp(join(tmpdir(), 'mpv weekly '));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(join(root, 'current'));
  let time = now;
  t.mock.method(Date, 'now', () => time);
  const get = t.mock.method(axios, 'get', async () => ({ data: [release(80)] }));
  const updater = new MpvUpdater(root, '');
  await updater.check(now);
  get.mock.mockImplementationOnce(async () => ({ data: [release(71)] }));
  await assert.rejects(updater.check(now, undefined, true), /72 heures/);
  assert.equal(get.mock.callCount(), 2);
  time += 7 * 86400000;
  await updater.check(now);
  assert.equal(get.mock.callCount(), 2);
  time++;
  await updater.check(now);
  assert.equal(get.mock.callCount(), 3);
});
