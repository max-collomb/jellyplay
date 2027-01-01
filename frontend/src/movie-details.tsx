import { SeenStatus } from '@jellyplay/shared/enums';
import type { DbCredit } from '@jellyplay/shared/models/credit';
import type { DbMovie, UserMovieStatus } from '@jellyplay/shared/models/movie';
import React from 'react';
import Dropdown from 'react-bootstrap/Dropdown';
import Spinner from 'react-bootstrap/Spinner';
import Tab from 'react-bootstrap/Tab';
import Tabs from 'react-bootstrap/Tabs';
import { ArrowLeft, Check2, EyeSlash, PlayFill } from 'react-bootstrap-icons';
import Casting from './casting';
import {
  ctx,
  getMovieDuration,
  getMovieProgress,
  getUserMovieStatus,
  MoreToggle,
  MultiItem,
  playMovie,
  renderAudioInfos,
  renderFileSize,
  renderVideoInfos,
} from './common';
import FixMovieMetadataForm from './fix-movie-metadata-form';
import Rating from './rating';
import RenamingForm from './renaming-form';
import TmdbMovieRecommandations from './tmdb-movie-recommandations';
import YoutubeVideos from './youtube-videos';

type MovieDetailsProps = {
  movieId: number;
};
type MovieDetailsState = {
  movie: DbMovie;
  credits: DbCredit[];
  fixingMetadata: boolean;
  reloadingMetadata: boolean;
  renaming: boolean;
  tabKey: string;
  currentStatus: SeenStatus;
  percentPos: number;
};

export default class MovieDetails extends React.Component<MovieDetailsProps, MovieDetailsState> {
  constructor(props: MovieDetailsProps) {
    super(props);
    this.handleEventMoviePositionChanged = this.handleEventMoviePositionChanged.bind(this);
    this.state = {
      movie: {
        filename: '',
        tmdbid: 0,
        title: '',
        originalTitle: '',
        year: 0,
        duration: 0,
        directors: [],
        writers: [],
        cast: [],
        genres: [],
        countries: [],
        audience: 0,
        created: 0,
        filesize: 0,
        video: { width: 0, height: 0, codec: '' },
        audio: [],
        subtitles: [],
        synopsys: '',
        backdropPath: '',
        posterPath: '',
        userStatus: [],
        searchableContent: '',
        rating: 0,
        ratingTs: 0,
      },
      credits: [],
      tabKey: ctx.router.currentRoute?.state?.tabKey || 'cast',
      fixingMetadata: false,
      reloadingMetadata: false,
      renaming: false,
      currentStatus: SeenStatus.unknown,
      percentPos: 0,
    };
    this.loadMovie();
    ctx.apiClient.getCredits().then((credits) => this.setState({ credits }));
    ctx.eventBus.replace('will-navigate', ctx.router.saveScrollPosition.bind(ctx.router));
  }

  componentDidMount() {
    ctx.eventBus.on('movie-position-changed', this.handleEventMoviePositionChanged);
  }

  componentDidUpdate(prevProps: MovieDetailsProps, prevState: MovieDetailsState) {
    const { movieId } = this.props;
    const { movie } = this.state;
    if (!prevState.movie.tmdbid && movie.tmdbid) {
      ctx.router.restoreScrollPosition();
    }
    if (prevProps.movieId !== movieId) {
      this.setState({ tabKey: ctx.router.currentRoute?.state?.tabKey || 'cast' });
      this.loadMovie();
    }
  }

  componentWillUnmount() {
    ctx.eventBus.detach('movie-position-changed', this.handleEventMoviePositionChanged);
  }

  handleEventMoviePositionChanged(evt: Pick<DbMovie, 'filename' | 'userStatus'>): void {
    const { movie, percentPos, currentStatus } = this.state;
    if (evt.filename === movie.filename) {
      movie.userStatus = evt.userStatus;
      const us: UserMovieStatus | null = getUserMovieStatus(movie);
      const newPercentPos = us && movie.duration ? Math.floor(100 * (us.position / movie.duration)) : 0;
      const newStatus = us ? us.currentStatus : SeenStatus.unknown;
      if (newPercentPos !== percentPos || newStatus !== currentStatus) {
        this.setState({ percentPos: newPercentPos, currentStatus: newStatus });
      }
    }
  }

  handleCastClick(cast: DbCredit, evt: React.MouseEvent) {
    evt.preventDefault();
    ctx.router.navigateTo(`#/tmdb/person/${cast.tmdbid}`);
  }

  handleToggleStatus(status: SeenStatus, evt: React.MouseEvent<HTMLElement>): void {
    evt.stopPropagation();
    evt.preventDefault();
    const { movie } = this.state;
    ctx.apiClient.setMovieStatus(movie, ctx.user?.name, status).then((userStatus: UserMovieStatus[]) => {
      movie.userStatus = userStatus;
      this.setState({ movie });
    });
  }

  handleSetAudience(audience: number, evt: React.MouseEvent<HTMLElement>): void {
    evt.preventDefault();
    const { movie } = this.state;
    if (ctx.user?.admin) {
      ctx.apiClient.setMovieAudience(movie, audience).then((aud: number) => {
        movie.audience = aud;
        this.setState({ movie });
      });
    }
  }

  handleFixMetadataClick(evt: React.MouseEvent<HTMLElement>): void {
    evt.preventDefault();
    this.setState({ fixingMetadata: true });
  }

  handleReloadMetadataClick(evt: React.MouseEvent<HTMLElement>): void {
    evt.preventDefault();
    const { movie } = this.state;
    this.setState({ reloadingMetadata: true });
    ctx.apiClient
      .reloadMovieMetadata(movie.filename)
      .then((m) => this.setState({ movie: m, reloadingMetadata: false }));
  }

  handleFixingMetadataFormClose(newMovie?: DbMovie): void {
    const { movie } = this.state;
    this.setState({ movie: newMovie || movie, fixingMetadata: false });
  }

  handleRenameClick(evt: React.MouseEvent<HTMLElement>): void {
    evt.preventDefault();
    this.setState({ renaming: true });
  }

  handleRenamingFormClose(): void {
    this.setState({ renaming: false });
  }

  handleDeleteClick(evt: React.MouseEvent<HTMLElement>): void {
    evt.preventDefault();
    const { movie } = this.state;
    if (movie) {
      ctx.apiClient.deleteFile(movie.filename);
    }
  }

  handleClick(evt: React.MouseEvent<HTMLElement>): void {
    evt.stopPropagation();
    evt.preventDefault();
    const { movie } = this.state;
    playMovie(movie);
  }

  handleChangeTab(tabKey: string | null): void {
    this.setState({ tabKey: tabKey || 'cast' });
    ctx.router.saveState({ tabKey });
  }

  getCredit(id: number): DbCredit | null {
    const { credits } = this.state;
    for (const credit of credits) {
      if (credit.tmdbid === id) {
        return credit;
      }
    }
    return null;
  }

  loadMovie(): void {
    ctx.apiClient.getMovies().then((movies) => {
      const { movieId } = this.props;
      const fetchedMovie: DbMovie | undefined = movies.find((m) => m.tmdbid === movieId);
      if (fetchedMovie) {
        const us: UserMovieStatus | null = getUserMovieStatus(fetchedMovie);
        this.setState({
          movie: fetchedMovie,
          currentStatus: us ? us.currentStatus : SeenStatus.unknown,
          percentPos: us && fetchedMovie.duration ? Math.floor(100 * (us.position / fetchedMovie.duration)) : 0,
        });
      } else {
        const { movie } = this.state;
        this.setState({ movie: { ...movie, tmdbid: -1 } });
      }
    });
  }

  renderCredits(ids: number[]): React.JSX.Element {
    const links = [];
    for (const id of ids) {
      const credit: DbCredit | null = this.getCredit(id);
      if (credit) {
        links.push(
          <span className="cast" key={id}>
            <a href="#" onClick={this.handleCastClick.bind(this, credit)}>
              {credit.name}
            </a>
          </span>,
        );
      }
    }
    return <>{links}</>;
  }

  renderGenres(genres: string[]): React.JSX.Element {
    const links = [];
    for (const genre of genres) {
      links.push(
        <span className="genre" key={genre}>
          <a
            href="#"
            onClick={(event) => {
              event.preventDefault();
              ctx.eventBus.emit('set-search', { search: `genre:${genre}` });
            }}
          >
            {genre}
          </a>
        </span>,
      );
    }
    return <>{links}</>;
  }

  render(): React.JSX.Element {
    const { movie, reloadingMetadata, fixingMetadata, renaming, tabKey } = this.state;
    if (movie.tmdbid === -1) {
      return (
        <div>
          Film introuvable.{' '}
          <a
            href="#"
            onClick={(evt) => {
              evt.preventDefault();
              ctx.router.back();
            }}
          >
            Retour
          </a>
        </div>
      );
    }
    if (reloadingMetadata) {
      return (
        <div className="d-flex justify-content-center mt-5">
          Mise à jour des métadonnées &emsp;
          <Spinner animation="border" variant="light" />
        </div>
      );
    }
    if (fixingMetadata) {
      return <FixMovieMetadataForm movie={movie} onClose={this.handleFixingMetadataFormClose.bind(this)} />;
    }
    if (renaming) {
      return <RenamingForm movie={movie} onClose={this.handleRenamingFormClose.bind(this)} />;
    }
    const userStatus = getUserMovieStatus(movie);
    return (
      <div
        className="media-details movie"
        style={{
          background: `linear-gradient(rgba(0,0,0,0.6),rgba(0,0,0,0.6))${movie.backdropPath ? `, url(/images/backdrops_w1280${movie.backdropPath}) 100% 0% / cover fixed` : ''}`,
        }}
      >
        <div className="position-fixed" style={{ top: '65px', left: '1rem' }}>
          <a
            href="#"
            className="link-light"
            style={{ zIndex: 1 }}
            onClick={(evt) => {
              evt.preventDefault();
              ctx.router.back();
            }}
          >
            <ArrowLeft size={32} title="Retour" />
          </a>
        </div>
        <div className="media-poster">
          <span
            className="poster"
            style={{ backgroundImage: movie.posterPath ? `url(/images/posters_w780${movie.posterPath})` : '' }}
          >
            <b onClick={this.handleClick.bind(this)} className={ctx.hasHover ? '' : 'd-none'}>
              <PlayFill size="100%" className="h-auto" title="Lire" />
            </b>
            {getMovieProgress(movie)}
          </span>
        </div>
        <div className="title-bar">
          <div className="d-flex flex-column flex-lg-row">
            <div className="flex-grow-1 flex-shrink-1 pb-3">
              <h2>{movie.title}</h2>
              {movie.originalTitle && movie.originalTitle !== movie.title ? <h6>{movie.originalTitle}</h6> : null}
              <div>
                {movie.year > 0 ? movie.year : ''}
                &emsp;
                {getMovieDuration(movie)}
                &emsp;
                <img src={`/images/classification/${movie.audience}.svg`} alt={`-${movie.audience}`} width="18px" />
              </div>
            </div>
            <div className="actions pb-3">
              {movie.rating ? <Rating value={movie.rating} type="movie" tmdbid={movie.tmdbid} /> : undefined}
              <a href="#" className="link-light me-3" onClick={this.handleClick.bind(this)}>
                <PlayFill size={40} title="Lire" />
              </a>
              <a
                href="#"
                className={`link-light me-3${userStatus?.currentStatus === SeenStatus.seen || (userStatus?.currentStatus !== SeenStatus.toSee && userStatus?.seenTs?.length) ? ' active' : ''}${userStatus?.currentStatus === SeenStatus.wontSee ? ' d-none' : ''}`}
                onClick={this.handleToggleStatus.bind(
                  this,
                  userStatus?.currentStatus === SeenStatus.seen ? SeenStatus.toSee : SeenStatus.seen,
                )}
                title="Vu"
              >
                <Check2 size={40} title="Vu" />
              </a>
              <a
                href="#"
                className={`link-light me-3${userStatus?.currentStatus === SeenStatus.wontSee ? ' active' : ''}${userStatus?.seenTs.length ? ' d-none' : ''}`}
                onClick={this.handleToggleStatus.bind(
                  this,
                  userStatus?.currentStatus === SeenStatus.wontSee ? SeenStatus.unknown : SeenStatus.wontSee,
                )}
                title="Pas intéressé"
              >
                <EyeSlash size={40} title="Pas intéressé" />
              </a>
              <Dropdown className="d-inline-block">
                <Dropdown.Toggle as={MoreToggle} />
                <Dropdown.Menu align="end">
                  <Dropdown.Header>Audience</Dropdown.Header>
                  <Dropdown.Item as={MultiItem}>
                    {[0, 10, 12, 16, 18, 999].map((a) => (
                      <button
                        type="button"
                        disabled={!ctx.user?.admin}
                        key={a}
                        className={`audience-link p-2${ctx.user?.admin ? '' : ' disabled'}`}
                        onClick={this.handleSetAudience.bind(this, a)}
                      >
                        <img src={`/images/classification/${a}.svg`} alt={`-${a}`} width="20" />
                      </button>
                    ))}
                  </Dropdown.Item>
                  <Dropdown.Divider />
                  <Dropdown.Item onClick={this.handleFixMetadataClick.bind(this)} disabled={!ctx.user?.admin}>
                    Corriger les métadonnées...
                  </Dropdown.Item>
                  <Dropdown.Item onClick={this.handleReloadMetadataClick.bind(this)} disabled={!ctx.user?.admin}>
                    Recharger les métadonnées
                  </Dropdown.Item>
                  <Dropdown.Item onClick={this.handleRenameClick.bind(this)} disabled={!ctx.user?.admin}>
                    Renommer le fichier...
                  </Dropdown.Item>
                  <Dropdown.Item onClick={this.handleDeleteClick.bind(this)} disabled={!ctx.user?.admin}>
                    Supprimer
                  </Dropdown.Item>
                </Dropdown.Menu>
              </Dropdown>
            </div>
          </div>
        </div>
        <div className="content-bar">
          <div className="d-flex align-items-start mb-3 flex-column flex-lg-row">
            <div className="flex-grow-1 pe-5">
              <p>
                <span className="dd">{movie.filename}</span>
              </p>
              <p>
                <span className="dt">Genre</span>
                <span className="dd">{this.renderGenres(movie.genres)}</span>
              </p>
              <p>
                <span className="dt">Réalisé par</span>
                <span className="dd">{this.renderCredits(movie.directors)}</span>
              </p>
              {movie.writers.length > 0 ? (
                <p>
                  <span className="dt">
                    Scénariste
                    {movie.writers.length > 1 ? 's' : ''}
                  </span>
                  <span className="dd">{this.renderCredits(movie.writers)}</span>
                </p>
              ) : null}
            </div>
            <div className="flex-grow-1">
              <p>
                <span className="dt">Taille</span>
                <span className="dd">{renderFileSize(movie.filesize)}</span>
              </p>
              {movie.video ? (
                <p>
                  <span className="dt">Vidéo</span>
                  <span className="dd">{renderVideoInfos(movie.video)}</span>
                </p>
              ) : null}
              {movie.audio.length ? (
                <p>
                  <span className="dt">Audio</span>
                  <span className="dd">{renderAudioInfos(movie.audio)}</span>
                </p>
              ) : null}
              {movie.subtitles.length ? (
                <p>
                  <span className="dt">Sous-titres</span>
                  <span className="dd">{movie.subtitles.join(', ')}</span>
                </p>
              ) : null}
            </div>
          </div>
          <div className="d-flex align-items-start mb-3">
            <p className="synopsis">{movie.synopsys}</p>
          </div>
          <Tabs
            id="cast-similar-tabs"
            activeKey={tabKey}
            onSelect={this.handleChangeTab.bind(this)}
            className="constrained-width"
            mountOnEnter
          >
            <Tab eventKey="cast" title="Casting">
              <Casting cast={movie.cast} />
            </Tab>
            <Tab eventKey="similar" title="Recommandations">
              <TmdbMovieRecommandations movieId={movie.tmdbid} hidden={tabKey !== 'similar'} />
            </Tab>
            <Tab eventKey="trailers" title="Videos">
              <YoutubeVideos search={movie?.title || ''} />
            </Tab>
          </Tabs>
        </div>
      </div>
    );
  }
}
