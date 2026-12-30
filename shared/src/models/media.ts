export type VideoInfo = {
  width: number;
  height: number;
  codec: string;
};

export type AudioInfo = {
  ch: number;
  codec: string;
  lang: string;
};

export type FileInfo = {
  created: number; // timestamp de création du fichier
  video: VideoInfo;
  audio: AudioInfo[];
  subtitles: string[];
  duration: number;
  filesize: number;
  rawData?: unknown;
};
