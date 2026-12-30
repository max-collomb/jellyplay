import fs from 'node:fs';
import path from 'node:path';
import { filenameParse } from '@ctrl/video-filename-parser';
import type { HomeLists } from '@jellyplay/shared/contracts/catalog';
import type { ConfigResponse } from '@jellyplay/shared/contracts/config';
import type { ParsedFilenameResponse } from '@jellyplay/shared/contracts/download';
import { type MediaType, SeenStatus } from '@jellyplay/shared/enums';
import type { DbCredit } from '@jellyplay/shared/models/credit';
import { type AutoId, type DbDownload, isAutoImportActive } from '@jellyplay/shared/models/download';
import type { FileInfo } from '@jellyplay/shared/models/media';
import type { DbMovie, UserMovieStatus } from '@jellyplay/shared/models/movie';
import type { DbTvshow, Episode, UserEpisodeStatus, UserTvshowStatus } from '@jellyplay/shared/models/tvshow';
import type { UserWish } from '@jellyplay/shared/models/wish';
import {
  describeDownload,
  firstCandidate,
  generateFilename,
  generateFoldername,
} from '@jellyplay/shared/services/download';
import { selectCurrentEpisode } from '@jellyplay/shared/services/episode';
import { checkDiskSpace } from 'check-disk-space';
import type { FastifyReply, FastifyRequest } from 'fastify';
import Loki from 'lokijs';
import type { Seedbox } from './seedbox.js';
import { extractMovieTitle, mediaInfo, TmdbClient } from './tmdb.js';
import type { DataTables, ParsedShow } from './types.js';

const { LokiFsAdapter } = Loki;

type CatalogOptions = {
  moviesPath: string;
  tvshowsPath: string;
  rootPath: string;
};

type SetPositionMessage = {
  foldername?: string;
  filename: string;
  userName: string;
  position: number;
};

type SetStatusMessage = {
  foldername?: string;
  filename: string;
  userName: string;
  status: SeenStatus;
};

type SetMovieAudienceMessage = {
  filename: string;
  audience: number;
};

type SetTvshowAudienceMessage = {
  foldername: string;
  audience: number;
};

type FilenameMessage = {
  filename: string;
};

type FixMovieMetadataMessage = {
  filename: string;
  tmdbId: number;
};

type FixTvshowMetadataMessage = {
  foldername: string;
  tmdbId: number;
};

type RenameFileMessage = {
  oldFilename: string;
  newFilename: string;
};

type WishMessage = {
  userName: string;
  tmdbid: number;
  type: MediaType;
  title: string;
  posterPath: string;
  year: number;
};

type DownloadMessage = {
  path: string;
};

type AutoIdMessage = {
  path: string;
  autoId: AutoId;
};

type ImportMovieDownloadMessage = {
  path: string;
  tmdbId: number;
  year: number;
  filename: string;
  audience?: number;
};

type ImportTvshowDownloadMessage = {
  path: string;
  tmdbId: number;
  foldername: string;
  audience?: number;
};

const videoExts = ['.avi', '.mkv', '.mp4', '.mpg', '.mpeg', '.wmv'];

const pathExists = async (target: string) => !!(await fs.promises.stat(target).catch(() => false));

export class Catalog {
  moviesPath: string;

  tvshowsPath: string;

  rootPath: string;

  dbReady: Promise<void>;

  db: Loki;

  tmdbClient: TmdbClient;

  tables: DataTables = {};

  scanning: boolean = false;

  scanLogs: string = '';

  lastUpdate: number = Date.now();

  seedbox?: Seedbox;

  constructor(options: CatalogOptions) {
    this.moviesPath = options.moviesPath;
    this.tvshowsPath = options.tvshowsPath;
    this.rootPath = options.rootPath;
    const dbFilename = this.moviesPath
      .slice(-32) // 32 derniers caractères du chemin
      .replace(/[\W]+/g, '_') // remplace tous les caractères autre que [a-zA-Z0-9] en _
      .replace(/_+/g, '_'); // remplace plusieurs _ consécutifs par un seul
    let dbLoaded: () => void;
    this.dbReady = new Promise((resolve) => {
      dbLoaded = resolve;
    });
    this.db = new Loki(
      // __dirname alternative : https://bobbyhadz.com/blog/javascript-dirname-is-not-defined-in-es-module-scope
      path.join(this.rootPath, 'db', dbFilename),
      {
        adapter: new LokiFsAdapter(),
        autoload: true,
        autoloadCallback: () => {
          this.initSchemas();
          dbLoaded();
        },
        autosave: true,
        autosaveInterval: 60_000,
      },
    );
    this.tmdbClient = new TmdbClient(
      global.config.tmdbApiKey,
      'fr-FR',
      path.join(this.rootPath, 'db', 'images'),
      this.log.bind(this),
    );
  }

  private initSchemas(): void {
    this.db.removeCollection('users');
    // this.db.removeCollection('movies');
    // this.db.removeCollection('tvshows');
    // this.db.removeCollection('credits');
    // this.db.removeCollection('wishes');
    // this.db.removeCollection('downloaded');

    this.tables.users = this.db.getCollection('users');
    if (!this.tables.users) {
      this.tables.users = this.db.addCollection('users', {
        unique: ['name'],
        autoupdate: true,
        indices: ['name'],
      });
      this.tables.users.insert({
        name: 'max',
        audience: 999,
        admin: true,
        simplifiedUI: false,
        created: 1650837600000 /* UTC 2022-04-25 00:00:00.000 */,
      });
      this.tables.users.insert({
        name: 'flo',
        audience: 999,
        admin: true,
        simplifiedUI: false,
        created: 1659304800000 /* UTC 2022-08-01 00:00:00.000 */,
      });
      this.tables.users.insert({
        name: 'amélie',
        audience: 999,
        admin: false,
        simplifiedUI: false,
        created: 1659304800000 /* UTC 2022-08-01 00:00:00.000 */,
      });
      this.tables.users.insert({
        name: 'thomas',
        audience: 999,
        admin: false,
        simplifiedUI: false,
        created: 1659304800000 /* UTC 2022-08-01 00:00:00.000 */,
      });
      this.tables.users.insert({
        name: 'mjl',
        audience: 999,
        admin: false,
        simplifiedUI: true,
        created: 2145916800000 /* UTC 2038-01-01 00:00:00.000 */,
      });
      this.tables.users.insert({
        name: 'élise',
        audience: 999,
        admin: false,
        simplifiedUI: false,
        created: 1775772000000 /* UTC 2026-04-10 00:00:00.000 */,
      });
    }

    this.tables.wishes = this.db.getCollection('wishes');
    if (!this.tables.wishes) {
      this.tables.wishes = this.db.addCollection('wishes', {
        unique: ['tmdbid'],
        autoupdate: true,
        indices: ['title', 'tmdbid'],
      });
    }

    this.tables.movies = this.db.getCollection('movies');
    if (!this.tables.movies) {
      this.tables.movies = this.db.addCollection('movies', {
        unique: ['filename'],
        autoupdate: true,
        indices: ['filename', 'tmdbid'],
      });
    }

    this.tables.tvshows = this.db.getCollection('tvshows');
    if (!this.tables.tvshows) {
      this.tables.tvshows = this.db.addCollection('tvshows', {
        unique: ['foldername'],
        autoupdate: true,
        indices: ['foldername', 'tmdbid'],
      });
    }

    this.tables.credits = this.db.getCollection('credits');
    if (!this.tables.credits) {
      this.tables.credits = this.db.addCollection('credits', {
        unique: ['tmdbid'],
        autoupdate: true,
        indices: ['tmdbid'],
      });
    }

    this.tables.downloads = this.db.getCollection('downloads');
    if (!this.tables.downloads) {
      this.tables.downloads = this.db.addCollection('downloads', {
        unique: ['path'],
        autoupdate: true,
        indices: ['path'],
      });
    } else {
      for (const download of this.tables.downloads.find()) {
        if (isAutoImportActive(download)) continue;
        if (download.started && new Date(download.started) < new Date(Date.now() - 60 * 24 * 60 * 60 * 1000)) {
          // si plus vieux que 60 jours
          this.log(`[-] removing download ${download.path} (older than 60 days)`);
          this.tables.downloads.remove(download);
        } else if (!download.ignored && !download.imported) {
          if (!fs.existsSync(path.join(global.config.tmpPath, path.basename(download.path)))) {
            this.log(
              `[-] ignoring download ${path.join(global.config.tmpPath, path.basename(download.path))} (file doesn't exist anymore)`,
            );
            download.ignored = true;
            this.tables.downloads.update(download);
          }
        }
      }
    }
  }

  public async updateAll(): Promise<void> {
    for (const movie of this.tables.movies?.find() || []) {
      this.log(`updating movie ${movie.filename}`);
      movie.directors = [];
      movie.writers = [];
      movie.cast = [];
      movie.genres = [];
      movie.countries = [];

      this.scanLogs = '';
      const credits: DbCredit[] = await this.tmdbClient.getMovieData(movie);
      await mediaInfo(movie, path.join(this.moviesPath, movie.filename), this.log.bind(this));
      await this.insertCredits(credits);
      this.lastUpdate = Date.now();
    }

    for (const tvshow of this.tables.tvshows?.find() || []) {
      if (!tvshow.rating && tvshow.isSaga) {
        this.log(`updating tvshow ${tvshow.foldername}`);
        tvshow.seasons = [];
        tvshow.genres = [];
        tvshow.countries = [];

        this.scanLogs = '';
        if (tvshow.isSaga) {
          await this.tmdbClient.getCollectionData(tvshow);
        } else {
          await this.tmdbClient.getTvshowData(tvshow);
        }
        for (const episode of tvshow.episodes) {
          if (tvshow.isSaga) {
            await this.tmdbClient.addCollectionEpisode(tvshow, episode);
          } else {
            await this.tmdbClient.addTvshowEpisode(tvshow, episode);
          }
          await mediaInfo(
            episode,
            path.join(this.tvshowsPath, tvshow.foldername, episode.filename),
            this.log.bind(this),
          );
          if (episode.seasonNumber > 0 && !tvshow.seasons.some((s) => s.seasonNumber === episode.seasonNumber)) {
            const credits: DbCredit[] = await this.tmdbClient.addTvshowSeason(tvshow, episode.seasonNumber);
            await this.insertCredits(credits);
          }
        }
        this.lastUpdate = Date.now();
      }
    }
  }

  private log(message: string): void {
    console.log(message);
    this.scanLogs += `${message}\n`;
  }

  public async load(): Promise<void> {
    this.scanning = true;
    try {
      await this.serialize(() => this.scanLibrary());
    } finally {
      this.scanning = false;
    }
  }
  private async scanLibrary() {
    this.scanning = true;
    this.scanLogs = '';
    console.log('begin catalog_load');
    await this.dbReady;
    if (!this.recovered) {
      await this.restoreInterruptedMoves();
      this.recovered = true;
    }
    const creditSet: Set<number> = new Set<number>();
    const imgFilenameSet: Set<string> = new Set<string>();
    // await new Promise(resolve => setTimeout(resolve, 1_000));
    await this.scanMovies(creditSet, imgFilenameSet);
    // await new Promise(resolve => setTimeout(resolve, 1_000));
    await this.scanTvshows(creditSet, imgFilenameSet);
    if (this.tables.credits) {
      for (const credit of this.tables.credits.find()) {
        if (creditSet.has(credit.tmdbid)) {
          imgFilenameSet.add(path.join('profiles_w185', credit.profilePath));
        } else {
          this.log(`[-] credit unreferenced ${credit.name}`);
          this.tables.credits.remove(credit);
        }
      }
    }
    await this.clearUnusedImages(imgFilenameSet);
    console.log('end catalog_load');
    this.scanning = false;
  }

  private async clearUnusedImages(imgFilenameSet: Set<string>) {
    ['backdrops_w1280', 'backdrops_w780', 'posters_w780', 'posters_w342', 'profiles_w185', 'stills_w300'].forEach(
      async (foldername) => {
        const filenames = await fs.promises.readdir(path.join(this.rootPath, 'db', 'images', foldername));
        for (const filename of filenames) {
          if (!imgFilenameSet.has(path.join(foldername, filename)) && path.extname(filename).toLowerCase() === '.jpg') {
            this.log(`[-] deleting image ${path.join(foldername, filename)}`);
            await fs.promises.unlink(path.join(this.rootPath, 'db', 'images', foldername, filename));
          }
        }
      },
    );
  }

  private static async recursiveReaddir(rootPath: string): Promise<string[]> {
    const pathes: string[] = [];
    const readdir = async (folderPath: string, list: string[]): Promise<void> => {
      const filenames = await fs.promises.readdir(path.join(rootPath, folderPath));
      for (const filename of filenames) {
        const stat = await fs.promises.lstat(path.join(rootPath, folderPath, filename));
        if (stat.isDirectory()) {
          if (!filename.startsWith('.')) {
            await readdir(path.join(folderPath, filename), list);
          }
        } else if (videoExts.indexOf(path.extname(filename).toLowerCase()) > -1) {
          list.push(path.join(folderPath, filename));
        }
      }
    };
    await readdir('', pathes);
    return pathes;
  }

  private static async readDirectories(rootPath: string): Promise<string[]> {
    const pathes: string[] = [];
    const filenames = await fs.promises.readdir(rootPath);
    for (const filename of filenames) {
      const stat = await fs.promises.lstat(path.join(rootPath, filename));
      if (stat.isDirectory() && !filename.startsWith('.')) {
        pathes.push(filename);
      }
    }
    return pathes;
  }

  private async scanMovies(creditSet: Set<number>, imgFilenameSet: Set<string>) {
    this.log('begin scan_movies');
    // scanne le dossier pour détecter changements
    const filenames: string[] = await Catalog.recursiveReaddir(this.moviesPath);
    const filenameSet: Set<string> = new Set<string>();
    for (const filename of filenames) {
      filenameSet.add(filename);
      if (this.tables.movies?.find({ filename }).length === 0) {
        this.log(`[+] file added ${filename}`);
        try {
          const newMovie: DbMovie = {
            filename,
            tmdbid: -1,
            title: '',
            originalTitle: '',
            year: -1,
            duration: -1,
            directors: [],
            writers: [],
            cast: [],
            genres: [],
            countries: [],
            audience: 999,
            synopsys: '',
            backdropPath: '',
            posterPath: '',
            created: 0,
            filesize: -1,
            video: { width: -1, height: -1, codec: '' },
            audio: [],
            subtitles: [],
            userStatus: [],
            searchableContent: '',
            rating: 0,
            ratingTs: 0,
          };
          const credits: DbCredit[] = await this.tmdbClient.autoIdentifyMovie(newMovie);
          await mediaInfo(newMovie, path.join(this.moviesPath, newMovie.filename), this.log.bind(this));
          this.tables.movies.insert(newMovie);
          await this.insertCredits(credits);
        } catch (e) {
          console.error(e);
          this.log(e instanceof Error ? `[error] ${e.message}` : '[error] Unknown Error');
        }
      }
    }
    if (this.tables.movies) {
      for (const movie of this.tables.movies.find()) {
        if (filenameSet.has(movie.filename)) {
          movie.cast.forEach((c) => {
            creditSet.add(c.tmdbid);
          });
          movie.writers.forEach((id) => {
            creditSet.add(id);
          });
          movie.directors.forEach((id) => {
            creditSet.add(id);
          });
          imgFilenameSet
            .add(path.join('backdrops_w1280', movie.backdropPath))
            .add(path.join('backdrops_w780', movie.backdropPath));
          imgFilenameSet
            .add(path.join('posters_w780', movie.posterPath))
            .add(path.join('posters_w342', movie.posterPath));
        } else {
          this.log(`[-] file deleted ${movie.filename}`);
          this.tables.movies.remove(movie);
        }
      }
    }
    this.log('end scan_movies');
  }

  private async scanTvshows(creditSet: Set<number>, imgFilenameSet: Set<string>): Promise<void> {
    this.log('begin scan_tvshows');
    // scanne le dossier pour détecter changements
    const foldernames: string[] = await Catalog.readDirectories(this.tvshowsPath);
    const foldernameSet: Set<string> = new Set<string>();
    for (const foldername of foldernames) {
      foldernameSet.add(foldername);
      const folderpath: string = path.join(this.tvshowsPath, foldername);
      const result = this.tables.tvshows?.findOne({ foldername });
      let tvshow: DbTvshow | undefined;
      if (result) {
        tvshow = result;
      } else {
        try {
          this.log(`[+] folder added ${foldername}`);
          tvshow = {
            foldername,
            isSaga: foldername.toLowerCase().indexOf('[saga]') > -1,
            tmdbid: -1,
            title: '',
            originalTitle: '',
            synopsys: '',
            genres: [],
            countries: [],
            audience: 999,
            backdropPath: '',
            posterPath: '',
            userStatus: [],
            searchableContent: '',
            seasons: [],
            episodes: [],
            createdMin: 0,
            createdMax: 0,
            airDateMin: '',
            airDateMax: '',
            rating: 0,
            ratingTs: 0,
          };
          await this.tmdbClient.autoIdentifyTvshow(tvshow);
          this.tables.tvshows?.insert(tvshow);
        } catch (e) {
          console.error(e);
          this.log(e instanceof Error ? `[error] ${e.message}` : '[error] Unknown Error');
        }
      }

      if (tvshow) {
        try {
          const filenames: string[] = await Catalog.recursiveReaddir(folderpath);
          const filenameSet: Set<string> = new Set<string>();
          for (const filename of filenames) {
            filenameSet.add(filename);
            if (tvshow.episodes.filter((e) => e.filename === filename).length === 0) {
              this.log(`[+] file added ${filename}`);
              const episode: Episode = {
                filename,
                seasonNumber: -1,
                episodeNumbers: [],
                tmdbid: -1,
                title: '',
                airDate: '',
                duration: -1,
                synopsys: '',
                stillPath: '',
                created: 0,
                filesize: -1,
                video: { width: -1, height: -1, codec: '' },
                audio: [],
                subtitles: [],
                userStatus: [],
              };
              // episode
              if (tvshow.isSaga) {
                await this.tmdbClient.addCollectionEpisode(tvshow, episode);
              } else {
                await this.tmdbClient.addTvshowEpisode(tvshow, episode);
              }
              await mediaInfo(episode, path.join(folderpath, episode.filename), this.log.bind(this));
              // season
              if (episode.seasonNumber > 0 && !tvshow.seasons.some((s) => s.seasonNumber === episode.seasonNumber)) {
                const credits: DbCredit[] = await this.tmdbClient.addTvshowSeason(tvshow, episode.seasonNumber);
                await this.insertCredits(credits);
              }
              tvshow.episodes.push(episode);
            }
          }

          // nettoyage des épisodes
          const seasonNumberSet: Set<number> = new Set<number>();
          for (const episode of tvshow.episodes) {
            if (filenameSet.has(episode.filename)) {
              seasonNumberSet.add(episode.seasonNumber);
              imgFilenameSet.add(path.join('stills_w300', episode.stillPath));
            } else {
              this.log(`[-] file deleted ${episode.filename}`);
              episode.filename = '';
            }
          }
          tvshow.episodes = tvshow.episodes.filter((e) => e.filename !== '');

          // nettoyage des saisons
          for (const season of tvshow.seasons) {
            if (seasonNumberSet.has(season.seasonNumber)) {
              season.cast.forEach((c) => {
                creditSet.add(c.tmdbid);
              });
              imgFilenameSet
                .add(path.join('posters_w780', season.posterPath))
                .add(path.join('posters_w342', season.posterPath));
            } else {
              this.log(`[-] season unreferenced ${season.seasonNumber}`);
            }
          }
          tvshow.seasons = tvshow.seasons.filter((s) => seasonNumberSet.has(s.seasonNumber));
          tvshow.createdMin =
            tvshow.episodes
              .map((e) => e.created)
              .sort()
              .shift() || 0;
          tvshow.createdMax =
            tvshow.episodes
              .map((e) => e.created)
              .sort()
              .pop() || 0;
          tvshow.airDateMin =
            tvshow.episodes
              .map((e) => e.airDate)
              .sort()
              .shift() || '';
          tvshow.airDateMax =
            tvshow.episodes
              .map((e) => e.airDate)
              .sort()
              .pop() || '';

          this.tables.tvshows?.update(tvshow);
        } catch (e) {
          console.error(e);
          this.log(e instanceof Error ? `[error] ${e.message}` : '[error] Unknown Error');
        }
      }
    }
    if (this.tables.tvshows) {
      for (const tvshow of this.tables.tvshows.find()) {
        if (foldernameSet.has(tvshow.foldername)) {
          for (const season of tvshow.seasons) {
            for (const credit of season.cast) {
              creditSet.add(credit.tmdbid);
            }
          }
          imgFilenameSet
            .add(path.join('backdrops_w1280', tvshow.backdropPath))
            .add(path.join('backdrops_w780', tvshow.backdropPath));
          imgFilenameSet
            .add(path.join('posters_w780', tvshow.posterPath))
            .add(path.join('posters_w342', tvshow.posterPath));
          // await this.tmdbClient.updateTvshowData(tvshow);
        } else {
          this.log(`[-] folder deleted ${tvshow.foldername}`);
          this.tables.tvshows.remove(tvshow);
        }
      }
    }
    // nettoyer tvshow.episodes et tvshow.seasons et les images
    this.log('end scan_tvshows');
  }

  // Fastify instance handler
  public async getConfig(request: FastifyRequest, reply: FastifyReply) {
    let userName: string = request.headers.authorization?.split(' ')[1] || '';
    [userName] = Buffer.from(userName, 'base64').toString('utf8').split(':');
    reply.send({
      userName,
      config: {
        auth: '',
        moviesLocalPath: '',
        tvshowsLocalPath: '',
        tmpPath: '',
        tmdbApiKey: global.config.tmdbApiKey,
        youtubeApiKey: global.config.youtubeApiKey,
        ruTorrentURL: '',
        seedboxHost: '',
        seedboxPort: 0,
        seedboxUser: '',
        seedboxPassword: '',
        seedboxPath: '',
      },
    } satisfies ConfigResponse & { config: Record<string, unknown> });
  }

  public async getLastUpdate(_request: FastifyRequest, reply: FastifyReply) {
    reply.send({ lastUpdate: this.lastUpdate });
  }

  public async getUsers(_request: FastifyRequest, reply: FastifyReply) {
    reply.send({ list: this.tables.users?.find() });
  }

  public async getMovies(_request: FastifyRequest, reply: FastifyReply) {
    reply.send({ list: this.tables.movies?.find(), lastUpdate: this.lastUpdate });
  }

  public async getMovie(request: FastifyRequest, reply: FastifyReply) {
    reply.send({
      movie: this.tables.movies?.find({ tmdbid: Number((request.params as { movieId: string }).movieId) }),
    });
  }

  public async getTvshows(_request: FastifyRequest, reply: FastifyReply) {
    reply.send({ list: this.tables.tvshows?.find(), lastUpdate: this.lastUpdate });
  }

  public async getCredits(_request: FastifyRequest, reply: FastifyReply) {
    reply.send({ list: this.tables.credits?.find(), lastUpdate: this.lastUpdate });
  }

  public async getHome(request: FastifyRequest, reply: FastifyReply) {
    const RECENT_LENGTH_MAX = 20;
    const user = this.tables.users?.findOne({ name: (request.params as { userName: string }).userName });
    const lists: HomeLists = {
      inProgress: [],
      recentMovies: [],
      recentTvshows: [],
    };
    if (user) {
      if (this.tables.movies) {
        for (const movie of this.tables.movies.find().sort((a, b) => b.created - a.created)) {
          let userStatus: UserMovieStatus | undefined;
          for (const us of movie.userStatus) {
            if (us.userName === user.name) {
              userStatus = us;
            }
          }
          if (userStatus && userStatus.position > 0) {
            lists.inProgress.push(movie);
          } else if (lists.recentMovies.length < RECENT_LENGTH_MAX && movie.created > user.created) {
            if (
              userStatus === undefined ||
              userStatus.currentStatus === SeenStatus.toSee ||
              (userStatus.currentStatus === SeenStatus.unknown && !userStatus.seenTs.length)
            ) {
              lists.recentMovies.push(movie);
            }
          } else if (userStatus && userStatus.currentStatus === SeenStatus.toSee) {
            lists.recentMovies.push(movie);
          }
        }
      }
      if (this.tables.tvshows) {
        for (const tvshow of this.tables.tvshows.find().sort((a, b) => b.createdMax - a.createdMax)) {
          if (tvshow.userStatus.some((us) => us.userName === user.name && us.currentStatus === SeenStatus.wontSee)) {
            continue;
          }
          let inProgressCount = 0;
          let seenCount = 0;
          let notSeenCount = 0;
          for (const episode of tvshow.episodes) {
            let userStatus: UserEpisodeStatus | undefined;
            for (const us of episode.userStatus) {
              if (us.userName === user.name) {
                userStatus = us;
              }
            }
            if (userStatus && userStatus.position > 0) {
              inProgressCount += 1;
            } else if (userStatus && (userStatus.seenTs.length || userStatus.currentStatus === SeenStatus.seen)) {
              seenCount += 1;
            } else if (
              !userStatus ||
              (userStatus.seenTs.length === 0 && userStatus.currentStatus !== SeenStatus.wontSee)
            ) {
              notSeenCount += 1;
            }
          }
          let userStatus: UserTvshowStatus | undefined;
          for (const us of tvshow.userStatus) {
            if (us.userName === user.name) {
              userStatus = us;
            }
          }
          const currentEpisode: Episode | undefined = selectCurrentEpisode(tvshow, user, { includeRewatches: false });
          if (
            inProgressCount > 0 ||
            (seenCount > 0 && notSeenCount > 0 && (currentEpisode?.episodeNumbers[0] || 0) > 1)
          ) {
            lists.inProgress.push(tvshow);
          } else if (
            lists.recentTvshows.length < RECENT_LENGTH_MAX &&
            tvshow.createdMax > user.created &&
            notSeenCount > 0
          ) {
            lists.recentTvshows.push(tvshow);
          } else if (userStatus && userStatus.currentStatus === SeenStatus.toSee) {
            lists.recentTvshows.push(tvshow);
          }
        }
      }
    }
    reply.send({ lists, lastUpdate: this.lastUpdate });
  }

  public async setMoviePosition(request: FastifyRequest, reply: FastifyReply) {
    const body: SetPositionMessage = request.body as SetPositionMessage;
    console.log('set_position ', body.filename, body.userName, body.position);
    const movie = this.tables.movies?.findOne({ filename: body.filename });
    if (movie) {
      let userStatus: UserMovieStatus | undefined;
      for (const us of movie.userStatus) {
        if (us.userName === body.userName) {
          userStatus = us;
          break;
        }
      }
      if (!userStatus) {
        userStatus = {
          userName: body.userName,
          position: 0,
          seenTs: [],
          currentStatus: SeenStatus.unknown,
        };
        movie.userStatus.push(userStatus);
      }
      userStatus.position = body.position;
      if (body.position > movie.duration * 0.9) {
        console.log('> 90 %');
        userStatus.position = 0;
        userStatus.currentStatus = SeenStatus.seen;
        const timestamp: number = Date.now();
        if (
          !userStatus.seenTs.length ||
          timestamp - userStatus.seenTs[userStatus.seenTs.length - 1] > 24 * 60 * 60 * 1_000
        ) {
          console.log('adding TS to seen array');
          this.lastUpdate = timestamp;
          userStatus.seenTs.push(timestamp);
        }
      }
      this.tables.movies?.update(movie);
      return reply.send({ userStatus: movie.userStatus });
    }
    return reply.send({});
  }

  public async setEpisodePosition(request: FastifyRequest, reply: FastifyReply) {
    const body: SetPositionMessage = request.body as SetPositionMessage;
    console.log('set_position ', body.foldername, body.filename, body.userName, body.position);
    const tvshow = this.tables.tvshows?.findOne({ foldername: body.foldername });
    if (tvshow) {
      const episode = tvshow.episodes.filter((e) => e.filename === body.filename).pop();
      if (episode) {
        let userStatus: UserEpisodeStatus | undefined;
        for (const us of episode.userStatus) {
          if (us.userName === body.userName) {
            userStatus = us;
            break;
          }
        }
        if (!userStatus) {
          userStatus = {
            userName: body.userName,
            position: 0,
            seenTs: [],
            currentStatus: SeenStatus.unknown,
          };
          episode.userStatus.push(userStatus);
        }
        userStatus.position = body.position;
        if (body.position > episode.duration * 0.9) {
          console.log('> 90 %');
          userStatus.position = 0;
          userStatus.currentStatus = SeenStatus.seen;
          const timestamp: number = Date.now();
          if (
            !userStatus.seenTs.length ||
            timestamp - userStatus.seenTs[userStatus.seenTs.length - 1] > 24 * 60 * 60 * 1_000
          ) {
            console.log('adding TS to seen array');
            this.lastUpdate = timestamp;
            userStatus.seenTs.push(timestamp);
          }
        }
        this.tables.tvshows?.update(tvshow);
        return reply.send({ userStatus: episode.userStatus });
      }
    }
    return reply.send({});
  }

  public async scanNow(_request: FastifyRequest, reply: FastifyReply) {
    if (!this.scanning) {
      this.load();
    }
    reply.send({ logs: this.scanLogs, finished: !this.scanning });
  }

  public async getScanProgress(request: FastifyRequest, reply: FastifyReply) {
    reply.send({
      logs: this.scanLogs.substring(parseFloat((request.params as { offset: string }).offset)),
      finished: !this.scanning,
    });
  }

  public async setMovieStatus(request: FastifyRequest, reply: FastifyReply) {
    const body: SetStatusMessage = request.body as SetStatusMessage;
    const movie = this.tables.movies?.findOne({ filename: body.filename });
    if (movie) {
      let userStatus: UserMovieStatus | undefined;
      for (const us of movie.userStatus) {
        if (us.userName === body.userName) {
          userStatus = us;
          break;
        }
      }
      if (!userStatus) {
        userStatus = {
          userName: body.userName,
          position: 0,
          seenTs: [],
          currentStatus: SeenStatus.unknown,
        };
        movie.userStatus.push(userStatus);
      }
      userStatus.currentStatus = body.status;
      if (userStatus.currentStatus === SeenStatus.seen && userStatus.position > 0) {
        userStatus.position = 0;
      }
      this.tables.movies?.update(movie);
      this.lastUpdate = Date.now();
      return reply.send({ userStatus: movie.userStatus });
    }
    return reply.send({});
  }

  public async setTvshowStatus(request: FastifyRequest, reply: FastifyReply) {
    const body: SetStatusMessage = request.body as SetStatusMessage;
    const tvshow = this.tables.tvshows?.findOne({ foldername: body.foldername });
    if (tvshow) {
      let userStatus: UserTvshowStatus | undefined;
      for (const us of tvshow.userStatus) {
        if (us.userName === body.userName) {
          userStatus = us;
          break;
        }
      }
      if (!userStatus) {
        userStatus = { userName: body.userName, currentStatus: SeenStatus.unknown };
        tvshow.userStatus.push(userStatus);
      }
      userStatus.currentStatus = body.status as SeenStatus;
      this.tables.tvshows?.update(tvshow);
      this.lastUpdate = Date.now();
      return reply.send({ userStatus: tvshow.userStatus });
    }
    return reply.send({});
  }

  public async setEpisodeStatus(request: FastifyRequest, reply: FastifyReply) {
    const body: SetStatusMessage = request.body as SetStatusMessage;
    const tvshow = this.tables.tvshows?.findOne({ foldername: body.foldername });
    if (tvshow) {
      const episode = tvshow.episodes.filter((e) => e.filename === body.filename).pop();
      if (episode) {
        let userStatus: UserEpisodeStatus | undefined;
        for (const us of episode.userStatus) {
          if (us.userName === body.userName) {
            userStatus = us;
            break;
          }
        }
        if (!userStatus) {
          userStatus = {
            userName: body.userName,
            position: 0,
            seenTs: [],
            currentStatus: SeenStatus.unknown,
          };
          episode.userStatus.push(userStatus);
        }
        userStatus.currentStatus = body.status as SeenStatus;
        if (userStatus.currentStatus === SeenStatus.seen && userStatus.position > 0) {
          userStatus.position = 0;
        }
        this.tables.tvshows?.update(tvshow);
        this.lastUpdate = Date.now();
        return reply.send({ userStatus: episode.userStatus });
      }
    }
    return reply.send({});
  }

  public async setMovieAudience(request: FastifyRequest, reply: FastifyReply) {
    const body: SetMovieAudienceMessage = request.body as SetMovieAudienceMessage;
    const movie = this.tables.movies?.findOne({ filename: body.filename });
    if (movie) {
      movie.audience = body.audience;
      this.tables.movies?.update(movie);
      this.lastUpdate = Date.now();
      return reply.send({ audience: movie.audience });
    }
    return reply.send({});
  }

  public async setTvshowAudience(request: FastifyRequest, reply: FastifyReply) {
    const body: SetTvshowAudienceMessage = request.body as SetTvshowAudienceMessage;
    const tvshow = this.tables.tvshows?.findOne({ foldername: body.foldername });
    if (tvshow) {
      tvshow.audience = body.audience;
      this.tables.tvshows?.update(tvshow);
      this.lastUpdate = Date.now();
      return reply.send({ audience: tvshow.audience });
    }
    return reply.send({});
  }

  public async parseFilename(request: FastifyRequest, reply: FastifyReply) {
    const body: FilenameMessage = request.body as FilenameMessage;
    return reply.send({ parsedFilename: await this.analyzeDownload(body.filename) });
  }
  private async analyzeDownload(filename: string) {
    const body = { filename };
    const existingTvshows: { [key: string]: string } = {};
    this.tables.tvshows?.find().forEach((tvshow) => {
      existingTvshows[`id${tvshow.tmdbid}`] = tvshow.foldername;
    });
    const parsedFilename: ParsedFilenameResponse = { existingTvshows, ...extractMovieTitle(body.filename) };

    if (fs.existsSync(path.join(global.config.tmpPath, path.basename(body.filename)))) {
      parsedFilename.asMovie = filenameParse(path.basename(body.filename).replace('[FR-EN]', '')); // supprime manuellement [FR-EN] qui est mal géré par la librairie
      parsedFilename.asTvshow = filenameParse(path.basename(body.filename), true) as ParsedShow;
      const fileInfo: FileInfo = {
        created: 0,
        filesize: -1,
        video: { width: -1, height: -1, codec: '' },
        audio: [],
        subtitles: [],
        duration: -1,
      };
      fileInfo.rawData = await mediaInfo(
        fileInfo,
        path.join(global.config.tmpPath, path.basename(body.filename)),
        console.log,
      );
      parsedFilename.fileInfo = fileInfo;
    }
    return parsedFilename;
  }

  private async insertCredits(credits: DbCredit[]): Promise<void> {
    if (this.tables.credits) {
      for (const credit of credits) {
        const existingCredits: DbCredit[] | undefined = this.tables.credits?.find({ tmdbid: credit.tmdbid });
        if (existingCredits.length === 0) {
          await this.tmdbClient.downloadProfileImage(credit);
          this.tables.credits.insert(credit);
        } else if (existingCredits[0].profilePath !== credit.profilePath) {
          existingCredits[0].profilePath = credit.profilePath;
          await this.tmdbClient.downloadProfileImage(credit);
          this.tables.credits.update(existingCredits[0]);
        }
      }
    }
  }

  public async reloadMovieMetadata(request: FastifyRequest, reply: FastifyReply) {
    const body: FilenameMessage = request.body as FilenameMessage;
    const movie = this.tables.movies?.findOne({ filename: body.filename });
    if (movie) {
      movie.directors = [];
      movie.writers = [];
      movie.cast = [];
      movie.genres = [];
      movie.countries = [];

      this.scanLogs = '';
      const credits: DbCredit[] = await this.tmdbClient.getMovieData(movie);
      await mediaInfo(movie, path.join(this.moviesPath, movie.filename), this.log.bind(this));
      await this.insertCredits(credits);
      this.lastUpdate = Date.now();
    }
    reply.send({ movie, log: this.scanLogs });
  }

  public async fixMovieMetadata(request: FastifyRequest, reply: FastifyReply) {
    const body: FixMovieMetadataMessage = request.body as FixMovieMetadataMessage;
    const movie = this.tables.movies?.findOne({ filename: body.filename });
    if (movie) {
      movie.tmdbid = body.tmdbId;
      movie.directors = [];
      movie.writers = [];
      movie.cast = [];
      movie.genres = [];
      movie.countries = [];

      await this.tmdbClient.getMovieData(movie);
      this.lastUpdate = Date.now();
    }
    reply.send({ movie });
  }

  public async reloadTvshowMetadata(request: FastifyRequest, reply: FastifyReply) {
    const body: FixTvshowMetadataMessage = request.body as FixTvshowMetadataMessage;
    const tvshow = this.tables.tvshows?.findOne({ foldername: body.foldername });
    if (tvshow) {
      // tvshow.episodes = []; on ne veut pas perdre les seenStatus
      tvshow.seasons = [];
      tvshow.genres = [];
      tvshow.countries = [];

      this.scanLogs = '';
      if (tvshow.isSaga) {
        await this.tmdbClient.getCollectionData(tvshow);
      } else {
        await this.tmdbClient.getTvshowData(tvshow);
      }
      for (const episode of tvshow.episodes) {
        if (tvshow.isSaga) {
          await this.tmdbClient.addCollectionEpisode(tvshow, episode);
        } else {
          await this.tmdbClient.addTvshowEpisode(tvshow, episode);
        }
        await mediaInfo(episode, path.join(this.tvshowsPath, tvshow.foldername, episode.filename), this.log.bind(this));
        if (episode.seasonNumber > 0 && !tvshow.seasons.some((s) => s.seasonNumber === episode.seasonNumber)) {
          const credits: DbCredit[] = await this.tmdbClient.addTvshowSeason(tvshow, episode.seasonNumber);
          await this.insertCredits(credits);
        }
      }
      this.lastUpdate = Date.now();
    }
    reply.send({ tvshow, log: this.scanLogs });
  }

  public async fixTvshowMetadata(request: FastifyRequest, reply: FastifyReply) {
    const body: FixTvshowMetadataMessage = request.body as FixTvshowMetadataMessage;
    const tvshow = this.tables.tvshows?.findOne({ foldername: body.foldername });
    if (tvshow) {
      tvshow.tmdbid = body.tmdbId;
      tvshow.episodes = [];
      tvshow.seasons = [];
      tvshow.genres = [];
      tvshow.countries = [];

      await this.tmdbClient.getTvshowData(tvshow);
      await this.serialize(() => this.scanTvshows(new Set<number>(), new Set<string>()));
      this.lastUpdate = Date.now();
      // pas de ménage des données de l'ancienne série => sera fait lors du prochain scan complet
    }
    reply.send({ tvshow });
  }

  public async renameFile(request: FastifyRequest, reply: FastifyReply) {
    let newFilename = '';
    const body: RenameFileMessage = request.body as RenameFileMessage;
    const movie = this.tables.movies?.findOne({ filename: body.oldFilename });
    if (movie) {
      try {
        if (!(await pathExists(path.join(this.moviesPath, body.newFilename)))) {
          // vérifie que le newFilename n'existe pas encore
          await fs.promises.rename(
            path.join(this.moviesPath, body.oldFilename),
            path.join(this.moviesPath, body.newFilename),
          );
          movie.filename = body.newFilename;
          this.tables.movies?.update(movie);
          this.lastUpdate = Date.now();
        }
      } catch (error) {
        console.log(error);
      }
      newFilename = movie.filename;
    }
    reply.send({ newFilename });
  }

  public async deleteFile(request: FastifyRequest, reply: FastifyReply) {
    const body: FilenameMessage = request.body as FilenameMessage;
    const movie = this.tables.movies?.findOne({ filename: body.filename });
    if (movie) {
      try {
        await fs.promises.rename(
          path.join(this.moviesPath, movie.filename),
          path.join(this.moviesPath, '.trash', movie.filename.split(path.sep).pop() || movie.filename),
        );
        this.tables.movies?.remove(movie);
        this.lastUpdate = Date.now();
      } catch (error) {
        console.log(error);
      }
    }
    return reply.send({});
  }

  public async getWishes(_request: FastifyRequest, reply: FastifyReply) {
    reply.send({ list: this.tables.wishes?.find(), lastUpdate: this.lastUpdate });
  }

  public async addWish(request: FastifyRequest, reply: FastifyReply) {
    const body: WishMessage = request.body as WishMessage;
    const wish = this.tables.wishes?.findOne({ tmdbid: body.tmdbid });
    if (wish) {
      let userWish: UserWish | undefined;
      for (const uw of wish.users) {
        if (uw.userName === body.userName) {
          userWish = uw;
          break;
        }
      }
      if (!userWish) {
        userWish = { userName: body.userName, added: new Date().toUTCString() };
        wish.users.push(userWish);
      }
      this.tables.wishes?.update(wish);
    } else {
      this.tables.wishes?.insert({
        tmdbid: body.tmdbid,
        type: body.type,
        title: body.title,
        posterPath: body.posterPath,
        year: body.year,
        users: [{ userName: body.userName, added: new Date().toUTCString() }],
      });
    }
    this.lastUpdate = Date.now();
    reply.send({ wish });
  }

  public async removeWish(request: FastifyRequest, reply: FastifyReply) {
    const body: WishMessage = request.body as WishMessage;
    let wish = this.tables.wishes?.findOne({ tmdbid: body.tmdbid });
    if (wish) {
      wish.users = wish.users.filter((w) => w.userName !== body.userName);
      if (wish.users.length) {
        this.tables.wishes?.update(wish);
      } else {
        this.tables.wishes?.remove(wish);
        wish = undefined;
      }
      this.lastUpdate = Date.now();
    }
    reply.send({ wish });
  }

  public async getDownloads(_request: FastifyRequest, reply: FastifyReply) {
    reply.send({ list: this.tables.downloads?.find(), lastUpdate: this.lastUpdate });
  }

  public async checkSeedbox(_request: FastifyRequest, reply: FastifyReply) {
    if (this.seedbox && this.tables.downloads) {
      this.seedbox.downloadNewFiles(this.tables.downloads);
    }
    return reply.send({});
  }

  public async addTorrentFileToSeedbox(request: FastifyRequest, reply: FastifyReply) {
    // Check if request has multipart content
    if (!request.isMultipart()) {
      return reply.code(400).send({ error: 'Request is not multipart' });
    }

    try {
      const data = await request.file();
      if (!data) {
        return reply.code(400).send({ error: 'No file uploaded' });
      }

      const chunks: Buffer[] = []; // Convert the stream to a buffer to ensure it's properly sent
      for await (const chunk of data.file) {
        chunks.push(Buffer.from(chunk));
      }

      if (data.file.truncated) return reply.code(413).send({ error: 'File too large' });
      await this.seedbox?.addTorrentFile(Buffer.concat(chunks), data.filename, false);
      return reply.send({});
    } catch (err) {
      if (err instanceof Error && 'code' in err && err.code === 'FST_REQ_FILE_TOO_LARGE')
        return reply.code(413).send({ error: 'File too large' });
      request.log.error(err);
      return reply.code(500).send({ error: 'Error uploading file' });
    }
  }

  public async getTorrentList(_request: FastifyRequest, reply: FastifyReply) {
    try {
      const list = await this.seedbox?.getTorrentList();
      reply.send({ list });
    } catch (error) {
      reply.status(500).send({ error });
    }
  }

  public async getTorrentFilters(_request: FastifyRequest, reply: FastifyReply) {
    try {
      const list = await this.seedbox?.getTorrentFilters();
      reply.send({ list });
    } catch (error) {
      reply.status(500).send({ error });
    }
  }

  public async getQuotas(_request: FastifyRequest, reply: FastifyReply) {
    try {
      const seedboxQuota = await this.seedbox?.getQuota();
      const diskspace = await checkDiskSpace(global.config.tmpPath);
      const nasQuota = { free: diskspace.free, total: diskspace.size };
      reply.send({ quotas: { seedbox: seedboxQuota, nas: nasQuota } });
    } catch (error) {
      reply.status(500).send({ error });
    }
  }

  public async removeTorrent(request: FastifyRequest, reply: FastifyReply) {
    const { hash } = request.body as { hash: string };
    try {
      await this.seedbox?.removeTorrent(hash);
      reply.send({});
    } catch (error) {
      reply.status(500).send({ error });
    }
  }

  public async ignoreDownload(request: FastifyRequest, reply: FastifyReply) {
    const body: DownloadMessage = request.body as DownloadMessage;
    const download = this.tables.downloads?.findOne({ path: body.path });
    if (download && isAutoImportActive(download)) return reply.status(409).send({ error: 'Import in progress' });
    if (download) {
      download.ignored = !download.ignored;
      this.lastUpdate = Date.now();
    }
    reply.send({ download });
  }

  public async deleteDownload(request: FastifyRequest, reply: FastifyReply) {
    const body: DownloadMessage = request.body as DownloadMessage;
    const download = this.tables.downloads?.findOne({ path: body.path });
    if (download && isAutoImportActive(download)) return reply.status(409).send({ error: 'Import in progress' });
    if (this.tables.downloads && download) {
      this.tables.downloads.remove(download);
      this.lastUpdate = Date.now();
    }
    reply.send({ list: this.tables.downloads?.find(), lastUpdate: this.lastUpdate });
  }

  public async setAutoId(request: FastifyRequest, reply: FastifyReply) {
    const body: AutoIdMessage = request.body as AutoIdMessage;
    const download = this.tables.downloads?.findOne({ path: body.path });
    if (download && isAutoImportActive(download)) return reply.status(409).send({ error: 'Import in progress' });
    if (!download) {
      reply.status(404);
      return reply.send({ error: 'download not found' });
    }
    download.autoId = body.autoId;
    this.updateDownload(download);
    return reply.send({ download });
  }

  private recovered = false;
  // Restore files moved before the database commit, before the general scan can guess their identity.
  private async restoreInterruptedMoves() {
    for (const d of this.tables.downloads?.find() ?? []) {
      const id = d.autoId;
      if (d.autoImportStatus !== 'importing' || !id || d.imported || d.ignored) continue;
      const filename = path.basename(d.path);
      const source = path.join(global.config.tmpPath, filename);
      if (fs.existsSync(source)) continue;
      const name = path.basename(id.filename);
      const movie = id.mediaType === 'movie';
      const indexed = movie
        ? this.tables.movies?.findOne({ filename: name })
        : this.tables.tvshows?.findOne({ foldername: name })?.episodes.some((e) => e.filename === filename);
      const target = movie ? path.join(this.moviesPath, name) : path.join(this.tvshowsPath, name, filename);
      if (!indexed && fs.existsSync(target) && fs.statSync(target).size === d.size) {
        await fs.promises.rename(target, source);
        if (!movie && !this.tables.tvshows?.findOne({ foldername: name }))
          await fs.promises.rmdir(path.dirname(target)).catch(console.error);
      }
    }
  }
  private queue = Promise.resolve();
  private serialize<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  private updateDownload(d: DbDownload) {
    this.tables.downloads?.update(d);
    this.lastUpdate = Date.now();
  }
  private checkpoint() {
    return new Promise<void>((resolve, reject) => this.db.saveDatabase((err) => (err ? reject(err) : resolve())));
  }
  resumeImports() {
    for (const d of this.tables.downloads?.find() ?? []) {
      if (isAutoImportActive(d) && !d.imported && !d.ignored) this.enqueueDownload(d, true);
    }
  }
  enqueueDownload(d: DbDownload, resume = false) {
    if (!resume) d.autoImportStatus = 'identifying';
    this.updateDownload(d);
    const saved = this.checkpoint().catch((error: unknown) => ({ error }));
    return this.serialize(async () => {
      try {
        const failure = await saved;
        if (failure) throw failure.error;
        const source = path.join(global.config.tmpPath, path.basename(d.path));
        if (resume && d.autoImportStatus === 'importing' && d.autoId && !fs.existsSync(source)) {
          const id = d.autoId;
          const movie = id.mediaType === 'movie';
          const target = movie
            ? path.join(this.moviesPath, path.basename(id.filename))
            : path.join(this.tvshowsPath, path.basename(id.filename), path.basename(source));
          const record = movie
            ? this.tables.movies?.findOne({ filename: id.filename })
            : this.tables.tvshows?.findOne({ foldername: id.filename });
          if (
            !record ||
            record.tmdbid !== id.tmdbId ||
            !fs.existsSync(target) ||
            ('episodes' in record && !record.episodes.some((e) => e.filename === path.basename(source)))
          )
            throw Error('Incomplete import');
        } else {
          const id = resume && d.autoImportStatus === 'importing' && d.autoId ? d.autoId : await this.identify(d.path);
          d.autoId = id;
          d.autoImportStatus = 'importing';
          this.updateDownload(d);
          await this.checkpoint();
          if (id.mediaType === 'movie')
            id.audience = (await this.importMovie({ ...id, path: d.path })).newMovie.audience;
          else
            id.audience = (await this.importShow({ ...id, path: d.path, foldername: id.filename })).newTvshow.audience;
        }
        d.imported = true;
        delete d.autoImportStatus;
      } catch (error) {
        console.error(d.path, d.autoImportStatus, error);
        d.autoImportStatus = 'failed';
      }
      this.updateDownload(d);
      await this.checkpoint().catch(console.error);
    });
  }
  private async identify(filename: string): Promise<AutoId> {
    const { title, year, mediaType, fileInfo, existingTvshows } = describeDownload(
      filename,
      await this.analyzeDownload(filename),
    );
    if (!title || !fileInfo) throw Error('Missing media information');
    const base = { username: '', mediaType, audience: 999 };
    if (mediaType === 'movie') {
      const m = firstCandidate(await this.tmdbClient.searchMovies(title, year));
      if (!m?.id || !m.title) throw Error('Movie not found');
      const date = m.release_date?.slice(0, 4) || '';
      return {
        ...base,
        tvshowExists: false,
        tmdbId: m.id,
        title: m.title,
        year: Number(date),
        posterPath: m.poster_path ?? undefined,
        filename: generateFilename(m.title, date, m.original_language || '', fileInfo, filename),
      };
    }
    const t = firstCandidate(await this.tmdbClient.searchShows(title));
    if (!t?.id || !t.name) throw Error('Show not found');
    const existing = this.tables.tvshows?.findOne({ tmdbid: t.id });
    return {
      ...base,
      audience: existing?.audience ?? 999,
      tvshowExists: !!existing,
      tmdbId: t.id,
      title: t.name,
      year: Number(t.first_air_date?.slice(0, 4) || ''),
      posterPath: t.poster_path ?? undefined,
      filename: generateFoldername(t.name, existingTvshows, t.id),
    };
  }
  public importMovieDownload(request: FastifyRequest, reply: FastifyReply) {
    const body = request.body as ImportMovieDownloadMessage;
    return this.manualImport(body.path, reply, () => this.importMovie(body));
  }
  public importTvshowDownload(request: FastifyRequest, reply: FastifyReply) {
    const body = request.body as ImportTvshowDownloadMessage;
    return this.manualImport(body.path, reply, () => this.importShow(body));
  }
  private async manualImport(filename: string, reply: FastifyReply, task: () => Promise<unknown>) {
    const d = this.tables.downloads?.findOne({ path: filename });
    if (!d) return reply.status(404).send({ error: 'download not found' });
    if (isAutoImportActive(d) || d.imported || d.finished <= 0)
      return reply.status(409).send({ error: 'Download unavailable' });
    return this.serialize(async () => {
      if (d.imported || d.ignored || !this.tables.downloads?.findOne({ path: filename }))
        return reply.status(409).send({ error: 'Download unavailable' });
      try {
        const result = await task();
        d.imported = true;
        delete d.autoImportStatus;
        this.updateDownload(d);
        return reply.send(result);
      } catch (error) {
        console.error(error);
        return reply.status(500).send({ error: String(error) });
      }
    });
  }
  private async importMovie(body: ImportMovieDownloadMessage) {
    const filename = path.basename(body.filename);
    const filepath = path.join(this.moviesPath, filename);
    const source = path.join(global.config.tmpPath, path.basename(body.path));
    if (!this.tables.movies || this.tables.movies.findOne({ filename }) || fs.existsSync(filepath))
      throw Error('File already exists');
    const newMovie: DbMovie = {
      filename,
      tmdbid: body.tmdbId,
      title: '',
      originalTitle: '',
      year: body.year,
      duration: -1,
      directors: [],
      writers: [],
      cast: [],
      genres: [],
      countries: [],
      audience: body.audience === undefined ? 999 : body.audience,
      synopsys: '',
      backdropPath: '',
      posterPath: '',
      created: 0,
      filesize: -1,
      video: { width: -1, height: -1, codec: '' },
      audio: [],
      subtitles: [],
      userStatus: [],
      searchableContent: '',
      rating: 0,
      ratingTs: 0,
    };

    const credits = await this.tmdbClient.getMovieData(newMovie);
    await mediaInfo(newMovie, source, this.log.bind(this));
    await this.insertCredits(credits);
    if (fs.existsSync(filepath)) throw Error('File already exists');
    await fs.promises.rename(source, filepath);
    try {
      this.tables.movies.insert(newMovie);
    } catch (error) {
      await fs.promises.rename(filepath, source);
      throw error;
    }
    return { newMovie };
  }
  private async importShow(body: ImportTvshowDownloadMessage) {
    const foldername = path.basename(body.foldername);
    if (!foldername || foldername === '.' || foldername === '..' || !this.tables.tvshows) throw Error('Invalid folder');
    const folderpath = path.join(this.tvshowsPath, foldername);
    const filename = path.basename(body.path);
    const source = path.join(global.config.tmpPath, filename);
    const target = path.join(folderpath, filename);
    const existing = this.tables.tvshows.findOne({ foldername });
    if (fs.existsSync(target) || (existing && existing.tmdbid !== body.tmdbId)) throw Error('Destination conflict');
    const newTvshow: DbTvshow = {
      foldername,
      tmdbid: body.tmdbId,
      title: '',
      originalTitle: '',
      genres: [],
      countries: [],
      audience: body.audience === undefined ? 999 : body.audience,
      synopsys: '',
      backdropPath: '',
      posterPath: '',
      userStatus: [],
      searchableContent: '',
      episodes: [],
      seasons: [],
      isSaga: false,
      createdMin: 0,
      createdMax: 0,
      airDateMin: '',
      airDateMax: '',
      rating: 0,
      ratingTs: 0,
    };

    if (!existing) await this.tmdbClient.getTvshowData(newTvshow, Math.max);
    const created = !fs.existsSync(folderpath);
    if (created) await fs.promises.mkdir(folderpath);
    let moved = false;
    try {
      if (fs.existsSync(target)) throw Error('File already exists');
      await fs.promises.rename(source, target);
      moved = true;
      if (!existing) this.tables.tvshows.insert(newTvshow);
      await this.scanTvshows(new Set(), new Set());
      const show = this.tables.tvshows.findOne({ foldername });
      if (!show?.episodes.some((e) => e.filename === filename)) throw Error('Episode not indexed');
      return { newTvshow: show };
    } catch (error) {
      if (moved) await fs.promises.rename(target, source);
      if (!existing && this.tables.tvshows.findOne({ foldername })) this.tables.tvshows.remove(newTvshow);
      if (created) await fs.promises.rmdir(folderpath).catch(console.error);
      throw error;
    }
  }
}
