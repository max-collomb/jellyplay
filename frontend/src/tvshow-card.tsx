import { SeenStatus } from '@jellyplay/shared/enums';
import type { DbTvshow, Episode, UserEpisodeStatus, UserTvshowStatus } from '@jellyplay/shared/models/tvshow';
import React from 'react';
import { EyeSlash, Film, PinAngle, PlayFill } from 'react-bootstrap-icons';
import {
  ctx,
  getEpisodeByFilename,
  getEpisodeCount,
  getEpisodeProgress,
  getEpisodeUserStatus,
  getSeasonCount,
  getTvshowUserStatus,
  playTvshow,
  selectCurrentEpisode,
} from './common';
import Rating from './rating';

type TvShowCardProps = {
  tvshow: DbTvshow;
  showNext: boolean;
  onStatusUpdated: () => void;
};
type TvShowCardState = {
  currentStatus: SeenStatus;
  percentPos: number;
};

export default class TvShows extends React.Component<TvShowCardProps, TvShowCardState> {
  constructor(props: TvShowCardProps) {
    super(props);
    this.handleEventEpisodePositionChanged = this.handleEventEpisodePositionChanged.bind(this);
    this.state = {
      currentStatus: SeenStatus.unknown,
      percentPos: 0,
    };
  }

  componentDidMount() {
    ctx.eventBus.on('episode-position-changed', this.handleEventEpisodePositionChanged);
  }

  componentWillUnmount() {
    ctx.eventBus.detach('episode-position-changed', this.handleEventEpisodePositionChanged);
  }

  handleEventEpisodePositionChanged(evt: Pick<Episode, 'filename' | 'userStatus'> & { foldername: string }): void {
    const { tvshow, onStatusUpdated } = this.props;
    const { percentPos, currentStatus } = this.state;
    if (evt.foldername === tvshow.foldername) {
      const episode: Episode | null = getEpisodeByFilename(tvshow, evt.filename);
      if (episode) {
        episode.userStatus = evt.userStatus;
        const us: UserEpisodeStatus | null = getEpisodeUserStatus(episode);
        const newPercentPos = us && episode.duration ? Math.floor(100 * (us.position / episode.duration)) : 0;
        const newStatus = us ? us.currentStatus : SeenStatus.unknown;
        if (newPercentPos !== percentPos || newStatus !== currentStatus) {
          if (newStatus !== currentStatus && onStatusUpdated !== undefined) {
            onStatusUpdated();
          }
          this.setState({ percentPos: newPercentPos, currentStatus: newStatus });
        }
      }
    }
  }

  handleToggleStatus(status: SeenStatus, evt: React.MouseEvent<HTMLElement>): void {
    const { tvshow, onStatusUpdated } = this.props;
    ctx.apiClient.setTvshowStatus(tvshow, ctx.user?.name, status).then((userStatus: UserTvshowStatus[]) => {
      tvshow.userStatus = userStatus;
      this.setState({ currentStatus: status });
      if (onStatusUpdated !== undefined) {
        onStatusUpdated();
      }
    });
    evt.stopPropagation();
    evt.preventDefault();
  }

  handleClick(evt: React.MouseEvent<HTMLElement>): void {
    evt.stopPropagation();
    evt.preventDefault();
    const { tvshow } = this.props;
    ctx.router.navigateTo(`#/tvshow/${tvshow.tmdbid}`);
  }

  handlePlayTvshow(evt: React.MouseEvent<HTMLElement>): void {
    const { tvshow } = this.props;
    const episode: Episode | undefined = playTvshow(tvshow, undefined);
    if (episode) {
      const us: UserEpisodeStatus | null = getEpisodeUserStatus(episode);
      this.setState({
        currentStatus: us ? us.currentStatus : SeenStatus.unknown,
        percentPos: us && episode.duration ? Math.floor(100 * (us.position / episode.duration)) : 0,
      });
    }
    evt.stopPropagation();
    evt.preventDefault();
  }

  render(): React.JSX.Element {
    const { tvshow, showNext } = this.props;
    const userStatus = getTvshowUserStatus(tvshow);
    const infos = [];
    let progress: React.JSX.Element | null = null;
    let posterPath: string = '';
    if (showNext) {
      const episode: Episode | undefined = selectCurrentEpisode(tvshow);
      if (episode) {
        infos.push(
          <span key={1} className="next-episode text-center">
            {episode.seasonNumber > 0 ? <>S{episode.seasonNumber.toString().padStart(2, '0')}</> : null}
            {episode.episodeNumbers?.length ? (
              <>
                E{episode.episodeNumbers.map((n) => n.toString().padStart(2, '0')).join('/')}
                &nbsp;&ndash;&nbsp;
              </>
            ) : null}
            {episode.title || episode.filename}
          </span>,
        );
        progress = getEpisodeProgress(episode);
        tvshow.seasons.forEach((s) => {
          if (s.seasonNumber === episode.seasonNumber) {
            posterPath = s.posterPath;
          }
        });
      }
    } else {
      infos.push(
        <span key={1} className="year text-truncate">
          {getSeasonCount(tvshow)}
        </span>,
        <span key={2} className="duration text-truncate">
          {getEpisodeCount(tvshow)}
        </span>,
      );
    }
    posterPath = posterPath || tvshow.posterPath;
    return (
      <button
        type="button"
        data-focus-key={`tvshow-card-1-${tvshow.tmdbid}`}
        className={`flex-shrink-0 media-card portrait${ctx.user?.admin && (tvshow.audience === 999) ? ' audience-not-set' : ''}`}
        onClick={this.handleClick.bind(this)}
      >
        <span className="poster">
          {posterPath ? (
            <img src={`/images/posters_w342${posterPath}`} alt={tvshow.title} width="342" height="513" loading="lazy" />
          ) : (
            <span className="no-poster-picture">
              <Film size={100} title="Films" />
            </span>
          )}
          <b onClick={this.handlePlayTvshow.bind(this)} className={ctx.hasHover ? '' : 'd-none'}>
            <PlayFill size="100%" className="h-auto" title="Lire" />
          </b>
          <i className={ctx.hasHover ? '' : 'd-none'}>
            <em
              title="Pas intéressé"
              className={userStatus?.currentStatus === SeenStatus.wontSee ? 'active' : ''}
              onClick={this.handleToggleStatus.bind(
                this,
                userStatus?.currentStatus === SeenStatus.wontSee ? SeenStatus.unknown : SeenStatus.wontSee,
              )}
            >
              <EyeSlash size={20} aria-hidden="true" />
            </em>
            <em
              title="A voir"
              className={userStatus?.currentStatus === SeenStatus.toSee ? 'active' : ''}
              onClick={this.handleToggleStatus.bind(
                this,
                userStatus?.currentStatus === SeenStatus.toSee ? SeenStatus.unknown : SeenStatus.toSee,
              )}
            >
              <PinAngle size={20} aria-hidden="true" />
            </em>
          </i>
          {progress}
        </span>
        <div>
          {tvshow.rating ? <Rating value={tvshow.rating} /> : undefined}
          <div>
            <span className="title">{tvshow.title || tvshow.foldername}</span>
            <span className="infos d-flex justify-content-center">{infos}</span>
          </div>
        </div>
      </button>
    );
  }
}
