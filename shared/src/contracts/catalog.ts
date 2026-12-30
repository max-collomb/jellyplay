import type { DbMovie } from '../models/movie.js';
import type { DbTvshow } from '../models/tvshow.js';
export type HomeLists = {
  inProgress: (DbMovie | DbTvshow)[];
  recentMovies: DbMovie[];
  recentTvshows: DbTvshow[];
};

export type ScanStatus = {
  logs: string;
  finished: boolean;
};
