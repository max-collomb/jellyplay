import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { filenameParse } from '@ctrl/video-filename-parser';
import { Catalog } from '../dist/catalog.js';
import { server, startHttp } from '../dist/http.js';
import { Seedbox } from '../dist/seedbox.js';
import { mediaInfo } from '../dist/tmdb.js';

test('film et série', () => {
  const film = filenameParse('Arrival.2016.1080p.mkv');
  assert.equal(film.title, 'Arrival');
  assert.equal(film.year, '2016');
  const show = filenameParse('The.Office.S02E03.720p.mkv', true);
  assert.equal(show.title, 'The Office');
  assert.equal(show.seasons[0], 2);
  assert.equal(show.episodeNumbers[0], 3);
});

test('API locale', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'jelly-'));
  const root = join(dir, 'api');
  t.after(async () => {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  });
  for (const path of ['frontend/dist', 'api/dist', 'api/db/images']) await mkdir(join(dir, path), { recursive: true });
  for (const path of ['frontend/dist/index.html', 'api/dist/favicon.ico', 'api/db/images/a.png', 'api/movie.mp4'])
    await writeFile(join(dir, path), 'abcdef');
  global.config = {
    auth: 'test',
    moviesLocalPath: root,
    seedboxPassword: 'private',
    tmdbApiKey: 'key',
    youtubeApiKey: 'yt',
  };
  const catalog = Object.create(Catalog.prototype);
  catalog.tables = { users: { find: () => [{ name: 'u' }] } };
  await startHttp(root, catalog, false);
  const headers = { authorization: `Basic ${Buffer.from('u:test').toString('base64')}` };
  assert.equal((await server.inject('/frontend/index.html')).statusCode, 401);
  assert.equal((await server.inject({ url: '/images/a.png', headers, remoteAddress: '203.0.113.1' })).statusCode, 403);
  for (const url of ['/frontend/index.html', '/images/a.png', '/favicon.ico'])
    assert.equal((await server.inject({ url, headers })).statusCode, 200);
  const { userName, config } = (await server.inject({ url: '/catalog/config', headers })).json();
  assert.equal(userName, 'u');
  assert.equal(config.tmdbApiKey, 'key');
  assert.equal(config.youtubeApiKey, 'yt');
  assert.equal(config.auth, '');
  assert.equal(config.seedboxPassword, '');
  assert.equal(config.moviesLocalPath, '');
  assert.equal(config.seedboxPath, '');
  const partial = await server.inject({ url: '/files/movie/movie.mp4', headers: { ...headers, range: 'bytes=1-3' } });
  assert.equal(partial.statusCode, 206);
  assert.equal(partial.body, 'bcd');
  const form = new FormData();
  form.append('file', new Blob(['abc']), 'file.bin');
  const request = new Request('http://localhost', { method: 'POST', body: form });
  let received;
  catalog.seedbox = new Seedbox({ ruTorrentURL: 'http://localhost', user: 'u', password: 'test' });
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(new URL(url).pathname, '/php/addtorrent.php');
    received = await options.body.get('torrent_file').text();
    return new Response(null, { status: 204 });
  });
  const result = await server.inject({
    method: 'POST',
    url: '/catalog/downloads/add_torrent',
    headers: { ...headers, ...Object.fromEntries(request.headers) },
    payload: Buffer.from(await request.arrayBuffer()),
  });
  assert.equal(result.statusCode, 200);
  assert.equal(received, 'abc');
  const report = await mediaInfo({}, join(root, 'movie.mp4'), () => {});
  assert.ok(report.media.track.length);
});
