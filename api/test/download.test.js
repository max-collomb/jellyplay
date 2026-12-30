import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Catalog } from '../dist/catalog.js';

test('Import FTP, exclusion manuelle, reprise et collision', async (t) => {
  const tmpPath = await mkdtemp(join(tmpdir(), 'jelly-download-'));
  t.after(() => rm(tmpPath, { recursive: true, force: true }));
  global.config = { tmpPath };
  const moviesPath = join(tmpPath, 'movies');
  await mkdir(moviesPath);
  const d = { path: 'Film.2020.mp4', finished: 1, imported: false };
  const old = { path: 'ancien.mp4', finished: 1 };
  const movies = [];
  const downloads = [d, old];
  const c = Object.assign(Object.create(Catalog.prototype), {
    moviesPath,
    queue: Promise.resolve(),
    db: { saveDatabase: (cb) => cb() },
    tables: {
      downloads: { find: () => downloads, update: () => {}, findOne: () => d },
      movies: { findOne: ({ filename }) => movies.find((m) => m.filename === filename), insert: (m) => movies.push(m) },
    },
    tmdbClient: {
      searchMovies: async () => [
        { id: 1, title: 'Film', release_date: '2020' },
        { id: 2, title: 'Autre' },
      ],
      getMovieData: async () => [],
    },
    analyzeDownload: async () => ({
      title: 'Film',
      year: '2020',
      fileInfo: { video: {}, audio: [], subtitles: [], duration: 60 },
    }),
    log: () => {},
  });
  await writeFile(join(tmpPath, d.path), 'abcdef');
  const task = c.enqueueDownload(d);
  assert.equal(d.autoImportStatus, 'identifying');
  const reply = { status: (code) => ({ send: () => code }) };
  assert.equal(await c.importMovieDownload({ body: d }, reply), 409);
  await task;
  assert.equal(d.imported, true);
  assert.equal(movies[0].tmdbid, 1);
  assert.equal(movies[0].audience, 999);
  assert.equal(await readFile(join(moviesPath, movies[0].filename), 'utf8'), 'abcdef');
  d.imported = false;
  d.autoImportStatus = 'importing';
  c.resumeImports();
  await c.queue;
  assert.equal(d.imported, true);
  assert.equal(old.autoImportStatus, undefined);
  assert.equal(movies.length, 1);
  const dup = { path: 'duplicate.mp4', finished: 1 };
  await writeFile(join(tmpPath, dup.path), 'duplicate');
  await c.enqueueDownload(dup);
  assert.equal(dup.autoImportStatus, 'failed');
  assert.equal(await readFile(join(tmpPath, dup.path), 'utf8'), 'duplicate');
  c.tmdbClient.searchMovies = async () => [];

  const unknown = { path: 'unknown.mp4', finished: 1 };
  await c.enqueueDownload(unknown);
  assert.equal(unknown.autoImportStatus, 'failed');
  assert.equal(movies.length, 1);
  c.tvshowsPath = join(tmpPath, 'shows');
  await mkdir(c.tvshowsPath);
  const shows = [];
  c.tables.tvshows = {
    findOne: () => shows[0],
    insert: (show) => shows.push(show),
    update: () => {},
    find: () => shows,
  };
  c.tmdbClient.searchShows = async () => [{ id: 22, name: 'Serie' }];
  c.tmdbClient.getTvshowData = async (show) => {
    show.audience = 12;
  };
  c.tmdbClient.addTvshowEpisode = async () => {};
  const episodes = ['Serie.S01E01.mp4', 'Serie.S01E02.mp4'].map((path) => ({ path, finished: 1 }));
  for (const episode of episodes) await writeFile(join(tmpPath, episode.path), 'abcdef');
  await Promise.all(episodes.map((episode) => c.enqueueDownload(episode)));
  assert.equal(shows.length, 1);
  assert.equal(shows[0].episodes.length, 2);
  assert.equal(episodes[1].autoId.audience, 12);
  assert.ok(episodes.every((e) => e.imported));
});
