import type { SeenStatus } from '../enums.js';
import type { Cast } from '../models/credit.js';
import type { AudioInfo, VideoInfo } from '../models/media.js';
export type DbMovie = {
  filename: string;
  tmdbid: number;
  title: string;
  originalTitle: string;
  year: number;
  duration: number;
  directors: number[];
  writers: number[];
  cast: Cast[];
  genres: string[];
  countries: string[];
  audience: number;
  created: number; // timestamp de création du fichier
  filesize: number;
  video: VideoInfo;
  audio: AudioInfo[];
  subtitles: string[];
  synopsys: string;
  backdropPath: string;
  posterPath: string;
  userStatus: UserMovieStatus[];
  searchableContent: string; // title + originalTitle + year + genre + countries => toLowerCase + removeAccent
  rating: number;
  ratingTs: number;
};

export type UserMovieStatus = {
  userName: string;
  seenTs: number[];
  currentStatus: SeenStatus;
  // seen: number[];
  // toSee: boolean;
  // notInterested: boolean;
  position: number;
};
