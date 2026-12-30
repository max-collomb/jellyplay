import type { ParsedFilenameResponse } from '../contracts/download.js';
import type { FileInfo } from '../models/media.js';
export function cleanFileName(fileName: string): string {
  return (
    fileName
      // biome-ignore lint/suspicious/noControlCharactersInRegex: Strip invalid filename characters.
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
  );
}

export type ParsedFilename = {
  fileInfo?: FileInfo;
  existingTvshows: { [key: string]: string };
  mediaType: string;
  title: string;
  year: string;
};

export function describeDownload(path: string, data: ParsedFilenameResponse): ParsedFilename {
  const isTvshow = /S\d+E\d+/i.test(path) || /\d{1,2}x\d{2}(?!\d)/i.test(path);
  return {
    fileInfo: data.fileInfo,
    existingTvshows: data.existingTvshows,
    mediaType: isTvshow ? 'tvshow' : 'movie',
    title: isTvshow ? data.asTvshow?.title || data.title : data.asMovie?.title || data.title,
    year: isTvshow ? '' : data.asMovie?.year || data.year || '',
  };
}

export function generateFilename(
  title: string,
  year: string,
  originalLang: string,
  fileInfo: FileInfo | undefined,
  path0: string,
): string {
  const path = path0.toLowerCase();
  const duration = Math.round((fileInfo?.duration || 0) / 60);
  let definition = ' ';
  const width = fileInfo?.video.width || 0;
  const height = fileInfo?.video.height || 0;
  if (width > 3800 || height > 2000) {
    definition = ' 2160p ';
  } else if (width > 1900 || height > 1000) {
    definition = ' 1080p ';
  } else if (width > 1200 || height > 700) {
    definition = ' 720p ';
  }
  let hasFR = false;
  let hasEN = false;
  fileInfo?.audio.forEach((a) => {
    if (a.lang.toLowerCase().startsWith('fr')) {
      hasFR = true;
    } else if (a.lang.toLowerCase().startsWith('en') || a.lang.toLowerCase().includes('anglais')) {
      hasEN = true;
    }
  });
  let hasFRsubs = false;
  fileInfo?.subtitles.forEach((s) => {
    if (s.toLowerCase().startsWith('fr')) {
      hasFRsubs = true;
    }
  });
  let vf = 'vf';
  if (originalLang === 'fr') {
    vf = 'vof';
  } else if (path.includes('vfq')) {
    vf = 'vfq';
  } else if (path.includes('vff') || path.includes('truefrench')) {
    vf = 'vff';
  }
  let language = '';
  if (hasFR && hasEN && hasFRsubs) {
    language = `${vf}+vost`;
  } else if (hasFR && !hasEN) {
    language = vf;
  } else if (hasEN && hasFRsubs) {
    language = 'vost';
  }
  return cleanFileName(
    `${title} (${year}) [${duration}'${definition}${language}]${path.substring(path.lastIndexOf('.'))}`,
  );
}

export function generateFoldername(
  title: string,
  existingTvshows: { [key: string]: string } | undefined,
  id?: number,
  includeId: boolean = false,
): string {
  if (id && existingTvshows?.[`id${id}`]) {
    return existingTvshows[`id${id}`];
  }
  return cleanFileName(title + (includeId && id ? ` [id${id}]` : ''));
}

export function firstCandidate<T>(results?: T[]): T | undefined {
  return results?.[0];
}
