import type { SeenStatus } from '../enums.js';
import type { Cast } from '../models/credit.js';
import type { AudioInfo, VideoInfo } from '../models/media.js';
export type DbTvshow = {
  foldername: string;
  isSaga: boolean;
  tmdbid: number;
  title: string;
  originalTitle: string;
  countries: string[];
  synopsys: string;
  genres: string[];
  audience: number;
  backdropPath: string;
  posterPath: string;
  seasons: Season[];
  episodes: Episode[];
  userStatus: UserTvshowStatus[];
  createdMin: number;
  createdMax: number;
  airDateMin: string;
  airDateMax: string;
  searchableContent: string; // title + originalTitle + genre + countries => toLowerCase + removeAccent
  rating: number;
  ratingTs: number;
};

export type Episode = {
  tmdbid: number;
  filename: string;
  seasonNumber: number;
  episodeNumbers: number[];
  title: string;
  airDate: string;
  synopsys: string;
  duration: number;
  stillPath: string;
  created: number; // timestamp de création du fichier
  filesize: number;
  video: VideoInfo;
  audio: AudioInfo[];
  subtitles: string[];
  userStatus: UserEpisodeStatus[];
};

export type Season = {
  tmdbid: number;
  seasonNumber: number;
  episodeCount: number;
  year: number;
  synopsys: string;
  posterPath: string;
  cast: Cast[];
};

export type UserEpisodeStatus = {
  userName: string;
  seenTs: number[];
  currentStatus: SeenStatus;
  position: number;
};

export type UserTvshowStatus = {
  userName: string;
  currentStatus: SeenStatus;
};
