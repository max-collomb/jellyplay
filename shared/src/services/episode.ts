import { SeenStatus } from '../enums.js';
import type { DbTvshow, Episode } from '../models/tvshow.js';
import type { DbUser } from '../models/user.js';

export function getEpisodeUserStatus(episode: Episode, user?: DbUser) {
  return episode.userStatus.find((status) => status.userName === user?.name) ?? null;
}

export function selectCurrentEpisode(
  tvshow: DbTvshow,
  user: DbUser | undefined,
  options: { includeRewatches: boolean },
) {
  return tvshow.episodes
    .filter((episode) => {
      const status = getEpisodeUserStatus(episode, user);
      return (
        !status ||
        (status.seenTs.length === 0 && status.currentStatus !== SeenStatus.seen) ||
        (options.includeRewatches && status.currentStatus === SeenStatus.toSee)
      );
    })
    .sort((a, b) => {
      if (a.seasonNumber === b.seasonNumber) {
        return (a.episodeNumbers[0] || 0) - (b.episodeNumbers[0] || 0);
      }
      return (a.seasonNumber === -1 ? 999 : a.seasonNumber) - (b.seasonNumber === -1 ? 999 : b.seasonNumber);
    })
    .shift();
}
