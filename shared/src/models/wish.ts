import type { MediaType } from '../enums.js';
export type DbWish = {
  tmdbid: number;
  type: MediaType;
  title: string;
  posterPath: string;
  year: number;
  users: UserWish[];
};

export type UserWish = {
  userName: string;
  added: string; // date d'ajout
};
