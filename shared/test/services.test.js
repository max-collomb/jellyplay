import assert from 'node:assert/strict';
import test from 'node:test';
import { SeenStatus } from '../dist/enums.js';
import { getMovieAudiences, getTvshowAudiences } from '../dist/services/audience.js';
import { selectCurrentEpisode } from '../dist/services/episode.js';

test('US ratings', () => {
  assert.deepEqual(getMovieAudiences([{ iso_3166_1: 'US', release_dates: [{ certification: 'PG-13' }] }]), [12]);
  assert.deepEqual(getTvshowAudiences([{ iso_3166_1: 'US', rating: 'TV-14' }]), [12]);
});

test('episode order, viewer history and rewatches', () => {
  const episode = (seasonNumber, n, userStatus = []) => ({ seasonNumber, episodeNumbers: [n], userStatus });
  const seen = episode(1, 1, [{ userName: 'u', currentStatus: SeenStatus.seen, seenTs: [] }]);
  const again = episode(1, 2, [{ userName: 'u', currentStatus: SeenStatus.toSee, seenTs: [1] }]);
  const next = episode(1, 3);
  const special = episode(-1, 1);
  const show = { episodes: [special, next, again, seen] };
  const select = (name, includeRewatches) => selectCurrentEpisode(show, { name }, { includeRewatches });
  assert.equal(select('u', false), next);
  assert.equal(select('u', true), again);
  assert.equal(select('other', false), seen);
  assert.equal(show.episodes[0], special);
});
