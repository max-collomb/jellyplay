import type { DbCredit } from '@jellyplay/shared/models/credit';
import type { DbDownload } from '@jellyplay/shared/models/download';
import type { DbMovie } from '@jellyplay/shared/models/movie';
import type { DbTvshow } from '@jellyplay/shared/models/tvshow';
import type { DbUser } from '@jellyplay/shared/models/user';
import type { DbWish } from '@jellyplay/shared/models/wish';
import type { Collection } from 'lokijs';

export type { ParsedMovie, ParsedShow } from '@ctrl/video-filename-parser';

export type Config = {
  auth: string;
  moviesLocalPath: string;
  tvshowsLocalPath: string;
  tmpPath: string;
  tmdbApiKey: string;
  youtubeApiKey: string;
  ruTorrentURL: string;
  seedboxHost: string;
  seedboxPort: number;
  seedboxUser: string;
  seedboxPassword: string;
  seedboxPath: string;
};

export type DataTables = {
  users?: Collection<DbUser>;
  wishes?: Collection<DbWish>;
  movies?: Collection<DbMovie>;
  tvshows?: Collection<DbTvshow>;
  credits?: Collection<DbCredit>;
  downloads?: Collection<DbDownload>;
};

export type ExtractedMovieInfos = {
  title: string;
  year: string | null;
  tmdbid: number | null;
};
