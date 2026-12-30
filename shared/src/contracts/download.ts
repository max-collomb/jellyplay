import type { FileInfo } from '../models/media.js';
export type ParsedFilenameResponse = {
  title: string;
  year: string | null;
  fileInfo?: FileInfo;
  asMovie?: { title?: string; year?: string | null };
  asTvshow?: { title?: string };
  mediaInfo?: unknown;
  existingTvshows: { [key: string]: string };
};
