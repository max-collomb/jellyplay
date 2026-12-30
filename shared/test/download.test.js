import assert from 'node:assert/strict';
import test from 'node:test';
import { describeDownload, generateFilename, generateFoldername } from '../dist/services/download.js';

test('Détection et nommage des téléchargements', () => {
  const data = {
    title: 'Film',
    year: '2021',
    asTvshow: { title: 'Serie' },
    existingTvshows: { id2: 'Serie originale' },
  };
  assert.equal(describeDownload('Film.mkv', data).year, '2021');
  for (const file of ['S02E03.mkv', '2x03.mp4']) assert.equal(describeDownload(file, data).title, 'Serie');
  assert.equal(generateFoldername('Serie', data.existingTvshows, 2), 'Serie originale');
  assert.equal(
    generateFilename(
      'Film',
      '2021',
      'fr',
      { duration: 5400, video: { width: 1920, height: 1080 }, audio: [{ lang: 'fr' }], subtitles: [] },
      'Film.MKV',
    ),
    "Film (2021) [90' 1080p vof].mkv",
  );
});
