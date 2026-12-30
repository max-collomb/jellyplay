export type AutoId = {
  username: string;
  mediaType: string;
  tvshowExists: boolean;
  tmdbId: number; // -1 => search to be done, 0 => not found
  filename: string;
  posterPath?: string;
  title?: string;
  audience: number;
  year: number;
};

export type DbDownload = {
  path: string;
  size: number;
  progress: number;
  started: number;
  finished: number;
  imported: boolean;
  ignored: boolean;
  autoImportStatus?: 'identifying' | 'importing' | 'failed';
  autoId?: AutoId;
};

export type SeedboxTorrent = {
  name: string;
  size: number;
  hash: string;
  downloaded: number;
  uploaded: number;
  ratio: number;
  finished: number;
};

export type SeedboxFilter = {
  name: string;
  pattern: string;
  enabled: number;
};

export type Quota = {
  total: number;
  free: number;
};

export type Quotas = {
  seedbox: Quota;
  nas: Quota;
};

export function isAutoImportActive(d: DbDownload) {
  return d.autoImportStatus === 'identifying' || d.autoImportStatus === 'importing';
}
