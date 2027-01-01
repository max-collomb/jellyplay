import { SeenStatus } from '@jellyplay/shared/enums';
import type { DbMovie, UserMovieStatus } from '@jellyplay/shared/models/movie';
import React from 'react';
import { Check2, EyeSlash, Film, PlayFill } from 'react-bootstrap-icons';
import { ctx, getMovieDuration, getMovieLanguage, getMovieProgress, getUserMovieStatus, playMovie } from './common';
import Rating from './rating';

type MovieCardProps = {
  movie: DbMovie;
  onStatusUpdated: () => void;
};
type MovieCardState = {
  currentStatus: SeenStatus;
  percentPos: number;
};

export default class MovieCard extends React.Component<MovieCardProps, MovieCardState> {
  constructor(props: MovieCardProps) {
    super(props);
    const { movie } = this.props;
    this.handleEventMoviePositionChanged = this.handleEventMoviePositionChanged.bind(this);
    const us: UserMovieStatus | null = getUserMovieStatus(movie, ctx.user);
    this.state = {
      currentStatus: us ? us.currentStatus : SeenStatus.unknown,
      percentPos: us && movie.duration ? Math.floor(100 * (us.position / movie.duration)) : 0,
    };
  }

  componentDidMount() {
    ctx.eventBus.on('movie-position-changed', this.handleEventMoviePositionChanged);
  }

  componentWillUnmount() {
    ctx.eventBus.detach('movie-position-changed', this.handleEventMoviePositionChanged);
  }

  handleEventMoviePositionChanged = (evt: Pick<DbMovie, 'filename' | 'userStatus'>) => {
    const { movie, onStatusUpdated } = this.props;
    const { percentPos, currentStatus } = this.state;
    if (evt.filename === movie.filename) {
      movie.userStatus = evt.userStatus;
      const us: UserMovieStatus | null = getUserMovieStatus(movie, ctx.user);
      const newPercentPos = us && movie.duration ? Math.floor(100 * (us.position / movie.duration)) : 0;
      const newStatus = us ? us.currentStatus : SeenStatus.unknown;
      if (newPercentPos !== percentPos || newStatus !== currentStatus) {
        if (newStatus !== currentStatus && onStatusUpdated !== undefined) {
          onStatusUpdated();
        }
        this.setState({ percentPos: newPercentPos, currentStatus: newStatus });
      }
    }
  };

  handleToggleStatus(status: SeenStatus, evt: React.MouseEvent<HTMLElement>): void {
    evt.stopPropagation();
    evt.preventDefault();
    const { movie, onStatusUpdated } = this.props;
    ctx.apiClient.setMovieStatus(movie, ctx.user?.name, status).then((userStatus: UserMovieStatus[]) => {
      movie.userStatus = userStatus;
      this.setState({ currentStatus: status });
      if (onStatusUpdated !== undefined) {
        onStatusUpdated();
      }
    });
  }

  handleClick(evt: React.MouseEvent<HTMLElement>): void {
    evt.stopPropagation();
    evt.preventDefault();
    const { movie } = this.props;
    ctx.router.navigateTo(`#/movie/${movie.tmdbid}`);
  }

  handlePlayMovie(evt: React.MouseEvent<HTMLElement>): void {
    evt.stopPropagation();
    evt.preventDefault();
    const { movie } = this.props;
    playMovie(movie);
  }

  render(): React.JSX.Element {
    const { movie } = this.props;
    const userStatus = getUserMovieStatus(movie, ctx.user);
    const lang = getMovieLanguage(movie);
    return (
      <button
        type="button"
        data-focus-key={`movie-card-1-${movie.tmdbid}`}
        className={`flex-shrink-0 media-card portrait${ctx.user?.admin && (movie.audience === 999) ? ' audience-not-set' : ''}`}
        onClick={this.handleClick.bind(this)}
      >
        <span className="poster">
          {movie.posterPath ? (
            <img
              src={`/images/posters_w342${movie.posterPath}`}
              alt={movie.title}
              width="342"
              height="513"
              loading="lazy"
            />
          ) : (
            <span className="no-poster-picture">
              <Film size={100} title="Films" />
            </span>
          )}
          <b onClick={this.handlePlayMovie.bind(this)} className={ctx.hasHover ? '' : 'd-none'}>
            <PlayFill size="100%" className="h-auto" title="Lire" />
          </b>
          <i className={ctx.hasHover ? '' : 'd-none'}>
            <em
              title="Vu"
              className={
                (userStatus?.currentStatus === SeenStatus.seen ||
                (userStatus?.currentStatus !== SeenStatus.toSee && userStatus?.seenTs?.length)
                  ? 'active'
                  : '') + (userStatus?.currentStatus === SeenStatus.wontSee ? ' d-none' : '')
              }
              onClick={this.handleToggleStatus.bind(
                this,
                userStatus?.currentStatus === SeenStatus.seen ? SeenStatus.toSee : SeenStatus.seen,
              )}
            >
              <Check2 size={20} aria-hidden="true" />
            </em>
            <em
              title="Pas intéressé"
              className={
                (userStatus?.currentStatus === SeenStatus.wontSee ? ' active' : '') +
                (userStatus?.seenTs.length ? ' d-none' : '')
              }
              onClick={this.handleToggleStatus.bind(
                this,
                userStatus?.currentStatus === SeenStatus.wontSee ? SeenStatus.unknown : SeenStatus.wontSee,
              )}
            >
              <EyeSlash size={20} aria-hidden="true" />
            </em>
          </i>
          {getMovieProgress(movie)}
        </span>
        <div>
          {movie.rating ? <Rating value={movie.rating} /> : undefined}
          <div>
            <span className="title">{movie.title || movie.filename}</span>
            <span className="infos d-flex justify-content-center">
              <span className={`year${movie.year < 0 ? ' invisible' : ''}`}>{movie.year}</span>
              <span className={`lang${lang ? '' : ' invisible'}`} title={lang}>
                {lang}
              </span>
              <span className="duration">{getMovieDuration(movie)}</span>
            </span>
          </div>
        </div>
      </button>
    );
  }
}
