import { SeenStatus } from '@jellyplay/shared/enums';
import type { DbTvshow, Episode, Season, UserEpisodeStatus, UserTvshowStatus } from '@jellyplay/shared/models/tvshow';
import { selectCurrentEpisode } from '@jellyplay/shared/services/episode';
import React from 'react';
import Dropdown from 'react-bootstrap/Dropdown';
import OverlayTrigger from 'react-bootstrap/OverlayTrigger';
import Spinner from 'react-bootstrap/Spinner';
import Tab from 'react-bootstrap/Tab';
import Tabs from 'react-bootstrap/Tabs';
import Tooltip from 'react-bootstrap/Tooltip';
import { ArrowLeft, Check2, EyeSlash, Info, PinAngle, PlayFill } from 'react-bootstrap-icons';
import Casting from './casting';
import {
  ctx,
  getEpisodeByFilename,
  getEpisodeCount,
  getEpisodeDuration,
  getEpisodeProgress,
  getEpisodeUserStatus,
  getSeasonCount,
  getTvshowUserStatus,
  MoreToggle,
  MultiItem,
  playTvshow,
  renderAudioInfos,
  renderFileSize,
  renderVideoInfos,
  selectCurrentSeason,
} from './common';
import FixTvshowMetadataForm from './fix-tvshow-metadata-form';
import Rating from './rating';
import TmdbTvshowRecommandations from './tmdb-tvshow-recommandations';
import YoutubeVideos from './youtube-videos';

type TvshowDetailsProps = {
  tvshowId: number;
};
type TvshowDetailsState = {
  tvshow: DbTvshow;
  fixingMetadata: boolean;
  reloadingMetadata: boolean;
  tabSeason: number;
  nextEpisode?: Episode;
  tabKey: string;
  currentStatus: SeenStatus;
  percentPos: number;
};

export default class Tvshows extends React.Component<TvshowDetailsProps, TvshowDetailsState> {
  constructor(props: TvshowDetailsProps) {
    super(props);
    this.handleEventEpisodePositionChanged = this.handleEventEpisodePositionChanged.bind(this);
    this.state = {
      tvshow: {
        foldername: '',
        isSaga: false,
        tmdbid: 0,
        title: '',
        originalTitle: '',
        countries: [],
        synopsys: '',
        genres: [],
        audience: 0,
        backdropPath: '',
        posterPath: '',
        seasons: [],
        episodes: [],
        userStatus: [],
        createdMin: 0,
        createdMax: 0,
        airDateMin: '',
        airDateMax: '',
        searchableContent: '',
        rating: 0,
        ratingTs: 0,
      },
      tabSeason: -1,
      tabKey: ctx.router.currentRoute?.state?.tabKey || 'cast',
      fixingMetadata: false,
      reloadingMetadata: false,
      currentStatus: SeenStatus.unknown,
      percentPos: 0,
    };
    this.loadTvshow();
    ctx.eventBus.replace('will-navigate', ctx.router.saveScrollPosition.bind(ctx.router));
  }

  componentDidMount() {
    ctx.eventBus.on('episode-position-changed', this.handleEventEpisodePositionChanged);
  }

  componentDidUpdate(prevProps: TvshowDetailsProps, prevState: TvshowDetailsState) {
    const { tvshowId } = this.props;
    const { tvshow } = this.state;
    if (!prevState.tvshow.tmdbid && tvshow.tmdbid) {
      ctx.router.restoreScrollPosition();
    }
    if (prevProps.tvshowId !== tvshowId) {
      this.setState({ tabKey: ctx.router.currentRoute?.state?.tabKey || 'cast' });
      this.loadTvshow();
    }
  }

  componentWillUnmount() {
    ctx.eventBus.detach('episode-position-changed', this.handleEventEpisodePositionChanged);
  }

  handleEventEpisodePositionChanged(evt: Pick<Episode, 'filename' | 'userStatus'> & { foldername: string }): void {
    const { tvshow, percentPos, currentStatus } = this.state;
    if (evt.foldername === tvshow.foldername) {
      const episode: Episode | null = getEpisodeByFilename(tvshow, evt.filename);
      if (episode) {
        episode.userStatus = evt.userStatus;
        const us: UserEpisodeStatus | null = getEpisodeUserStatus(episode);
        const newPercentPos = us && episode.duration ? Math.floor(100 * (us.position / episode.duration)) : 0;
        const newStatus = us ? us.currentStatus : SeenStatus.unknown;
        if (newPercentPos !== percentPos || newStatus !== currentStatus) {
          this.setState({ percentPos: newPercentPos, currentStatus: newStatus });
        }
      }
    }
  }

  handleToggleStatus(status: SeenStatus, evt: React.MouseEvent<HTMLElement>): void {
    evt.stopPropagation();
    evt.preventDefault();
    const { tvshow } = this.state;
    ctx.apiClient.setTvshowStatus(tvshow, ctx.user?.name, status).then((userStatus: UserTvshowStatus[]) => {
      tvshow.userStatus = userStatus;
      this.setState({ tvshow });
    });
  }

  handleToggleEpisodeStatus(episode: Episode, status: SeenStatus, evt: React.MouseEvent<HTMLElement>): void {
    evt.stopPropagation();
    evt.preventDefault();
    const { tvshow } = this.state;
    ctx.apiClient.setEpisodeStatus(tvshow, episode, ctx.user?.name, status).then((userStatus: UserEpisodeStatus[]) => {
      episode.userStatus = userStatus;
      this.setState({ tvshow });
    });
  }

  handleSetAudience(audience: number, evt: React.MouseEvent<HTMLElement>): void {
    evt.preventDefault();
    const { tvshow } = this.state;
    if (ctx.user?.admin) {
      ctx.apiClient.setTvshowAudience(tvshow, audience).then((aud: number) => {
        tvshow.audience = aud;
        this.setState({ tvshow });
      });
    }
  }

  handleFixMetadataClick(evt: React.MouseEvent<HTMLElement>): void {
    evt.preventDefault();
    this.setState({ fixingMetadata: true });
  }

  handleReloadMetadataClick(evt: React.MouseEvent<HTMLElement>): void {
    evt.preventDefault();
    const { tvshow } = this.state;
    this.setState({ reloadingMetadata: true });
    ctx.apiClient
      .reloadTvshowMetadata(tvshow.foldername)
      .then((t) => this.setState({ tvshow: t, reloadingMetadata: false }));
  }

  handleFixingMetadataFormClose(tvshow?: DbTvshow): void {
    if (tvshow) {
      this.setState({ tvshow });
    }
    this.setState({ fixingMetadata: false });
  }

  handlePlayTvshow(episode: Episode | undefined, evt: React.MouseEvent<HTMLElement>): void {
    const { tvshow } = this.state;
    const episode2: Episode | undefined = playTvshow(tvshow, episode);
    if (episode2) {
      const us: UserEpisodeStatus | null = getEpisodeUserStatus(episode2);
      this.setState({
        currentStatus: us ? us.currentStatus : SeenStatus.unknown,
        percentPos: us && episode2.duration ? Math.floor(100 * (us.position / episode2.duration)) : 0,
      });
    }
    evt.stopPropagation();
    evt.preventDefault();
  }

  handleToggleAllStatus(season: number | undefined, status: SeenStatus): void {
    const { tvshow } = this.state;
    for (const episode of tvshow.episodes) {
      if (season === undefined || episode.seasonNumber === season) {
        ctx.apiClient
          .setEpisodeStatus(tvshow, episode, ctx.user?.name, status)
          .then((userStatus: UserEpisodeStatus[]) => {
            episode.userStatus = userStatus;
            this.setState({ tvshow });
          });
      }
    }
  }

  handleChangeTab(tabKey: string | null): void {
    this.setState({ tabKey: tabKey || 'cast' });
    ctx.router.saveState({ tabKey });
  }

  loadTvshow() {
    ctx.apiClient.getTvshows().then((tvshows) => {
      const { tvshowId } = this.props;
      const fetchedTvshow: DbTvshow | undefined = tvshows.find((t) => t.tmdbid === tvshowId);
      if (fetchedTvshow) {
        const nextEpisode = selectCurrentEpisode(fetchedTvshow, ctx.user, { includeRewatches: false });
        this.setState({
          tvshow: fetchedTvshow,
          nextEpisode,
          tabSeason: nextEpisode?.seasonNumber ?? selectCurrentSeason(fetchedTvshow),
        });
      } else {
        const { tvshow } = this.state;
        this.setState({ tvshow: { ...tvshow, tmdbid: -1 } });
      }
    });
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

  renderEpisode(tvshow: DbTvshow, episode: Episode): React.JSX.Element {
    const userStatus = getEpisodeUserStatus(episode);
    return (
      <div
        key={episode.filename}
        className={`episode-card d-flex flex-row my-3${tvshow.isSaga ? ' saga-episode-card' : ''}`}
      >
        {episode.stillPath ? (
          <span className="poster">
            <img src={`/images/stills_w300${episode.stillPath}`} alt="still" />
            <b onClick={this.handlePlayTvshow.bind(this, episode)} className={ctx.hasHover ? '' : 'd-none'}>
              <PlayFill size="100%" className="h-auto" title="Lire" />
            </b>
            {getEpisodeProgress(episode)}
          </span>
        ) : null}
        <div className="flex-grow-1">
          <div className="p-3 episode-title d-flex">
            <div className="flex-grow-1">
              <h5>
                {episode.seasonNumber > 0 ? <>S{episode.seasonNumber.toString().padStart(2, '0')}</> : null}
                {episode.episodeNumbers?.length ? (
                  <>
                    E{episode.episodeNumbers.map((n) => n.toString().padStart(2, '0')).join('/')}
                    &nbsp;&ndash;&nbsp;
                  </>
                ) : null}
                {episode.title || episode.filename}
              </h5>
              <div>
                {episode.airDate ? (
                  <span>
                    {new Date(episode.airDate).toLocaleString().substr(0, 10)}
                    &emsp;
                  </span>
                ) : null}
                {getEpisodeDuration(episode)}
                &emsp;
                {renderFileSize(episode.filesize)}
                &emsp;
              </div>
            </div>
            <div className="actions">
              <OverlayTrigger
                placement="bottom"
                overlay={
                  <Tooltip>
                    <span className="file-details">
                      <p>{episode.filename}</p>
                      {episode.video ? (
                        <p>
                          <span className="dt">Vidéo</span>
                          <span className="dd">{renderVideoInfos(episode.video)}</span>
                        </p>
                      ) : null}
                      {episode.audio.length ? (
                        <p>
                          <span className="dt">Audio</span>
                          <span className="dd">{renderAudioInfos(episode.audio)}</span>
                        </p>
                      ) : null}
                      {episode.subtitles.length ? (
                        <p>
                          <span className="dt">Sous-titres</span>
                          <span className="dd">{episode.subtitles.join(', ')}</span>
                        </p>
                      ) : null}
                    </span>
                  </Tooltip>
                }
              >
                <a href="#" className="link-light me-3" onClick={(e) => e.preventDefault()}>
                  <Info size={32} title="Informations" />
                </a>
              </OverlayTrigger>
              <a
                href="#"
                className="link-light me-3"
                data-initial-focus={episode === this.state.nextEpisode ? '' : undefined}
                onClick={this.handlePlayTvshow.bind(this, episode)}
              >
                <PlayFill size={40} title="Lire" />
              </a>
              <a
                href="#"
                className={`link-light me-3${userStatus?.currentStatus === SeenStatus.seen || (userStatus?.currentStatus !== SeenStatus.toSee && userStatus?.seenTs?.length) ? ' active' : ''}${userStatus?.currentStatus === SeenStatus.wontSee ? ' d-none' : ''}`}
                onClick={this.handleToggleEpisodeStatus.bind(
                  this,
                  episode,
                  userStatus?.currentStatus === SeenStatus.seen ? SeenStatus.toSee : SeenStatus.seen,
                )}
                title="Vu"
              >
                <Check2 size={40} title="Vu" />
              </a>
            </div>
          </div>
          <p className="m-3">{episode.synopsys}</p>
        </div>
      </div>
    );
  }

  render(): React.JSX.Element {
    const { tvshow, fixingMetadata, reloadingMetadata, tabSeason, tabKey } = this.state;
    if (tvshow.tmdbid === -1) {
      return (
        <div>
          Série introuvable.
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
    if (tvshow.tmdbid !== this.props.tvshowId) {
      return <Spinner animation="border" variant="light" />;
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
      return <FixTvshowMetadataForm tvshow={tvshow} onClose={this.handleFixingMetadataFormClose.bind(this)} />;
    }
    const selectedSeason: Season | undefined = tvshow.seasons.filter((s) => s.seasonNumber === tabSeason).shift();
    const seasons = tvshow.seasons.slice(0).sort((a, b) => a.seasonNumber - b.seasonNumber);
    const unknownSeasonEpisodeCount: number = tvshow.episodes.filter((e) => e.seasonNumber === -1).length;
    if (unknownSeasonEpisodeCount > 0) {
      seasons.push({
        tmdbid: -1,
        seasonNumber: -1,
        episodeCount: unknownSeasonEpisodeCount,
        year: 0,
        synopsys: '',
        posterPath: '',
        cast: [],
      });
    }
    const userStatus = getTvshowUserStatus(tvshow);
    return (
      <div
        className="media-details tvshow"
        style={{
          background: `linear-gradient(rgba(0,0,0,0.6),rgba(0,0,0,0.6))${tvshow.backdropPath ? `, url(/images/backdrops_w1280${tvshow.backdropPath}) 100% 0% / cover fixed` : ''}`,
        }}
      >
        <div className="position-fixed" style={{ top: '65px', left: '1rem' }}>
          <a
            href="#"
            className="link-light"
            onClick={(evt) => {
              evt.preventDefault();
              ctx.router.back();
            }}
          >
            <ArrowLeft size={32} title="Retour" />
          </a>
        </div>
        <div className="clearfix">
          <div className="media-poster">
            <span
              className="poster"
              style={{
                backgroundImage:
                  selectedSeason?.posterPath || tvshow.posterPath
                    ? `url(/images/posters_w780${selectedSeason?.posterPath || tvshow.posterPath})`
                    : '',
              }}
            >
              <b onClick={this.handlePlayTvshow.bind(this, undefined)}>
                <PlayFill size="100%" className="h-auto" title="Lire" />
              </b>
            </span>
          </div>
          <div className="title-bar">
            <div className="d-flex flex-column flex-lg-row">
              <div className="flex-grow-1 flex-shrink-1 pb-3">
                <h2>{tvshow.title}</h2>
                {tvshow.originalTitle && tvshow.originalTitle !== tvshow.title ? <h6>{tvshow.originalTitle}</h6> : null}
                <div>
                  {getSeasonCount(tvshow)}
                  &emsp;
                  {getEpisodeCount(tvshow)}
                  &emsp;
                  <img src={`/images/classification/${tvshow.audience}.svg`} alt={`-${tvshow.audience}`} width="18px" />
                </div>
              </div>
              <div className="actions pb-3">
                {tvshow.rating ? <Rating value={tvshow.rating} type="tv" tmdbid={tvshow.tmdbid} /> : undefined}
                <a href="#" className="link-light me-3" onClick={this.handlePlayTvshow.bind(this, undefined)}>
                  <PlayFill size={40} title="Lire" />
                </a>
                <a
                  href="#"
                  className={`link-light me-3${userStatus?.currentStatus === SeenStatus.wontSee ? ' active' : ''}`}
                  onClick={this.handleToggleStatus.bind(
                    this,
                    userStatus?.currentStatus === SeenStatus.wontSee ? SeenStatus.unknown : SeenStatus.wontSee,
                  )}
                  title="Pas intéressé"
                >
                  <EyeSlash size={40} title="Pas intéressé" />
                </a>
                <a
                  href="#"
                  className={`link-light me-3${userStatus?.currentStatus === SeenStatus.toSee ? ' active' : ''}`}
                  onClick={this.handleToggleStatus.bind(
                    this,
                    userStatus?.currentStatus === SeenStatus.toSee ? SeenStatus.unknown : SeenStatus.toSee,
                  )}
                  title="A voir"
                >
                  <PinAngle size={40} title="Épingler" />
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
                    <Dropdown.Item onClick={this.handleToggleAllStatus.bind(this, undefined, SeenStatus.seen)}>
                      Tout marquer comme vu
                    </Dropdown.Item>
                    <Dropdown.Item onClick={this.handleToggleAllStatus.bind(this, undefined, SeenStatus.toSee)}>
                      Tout marquer comme non vu
                    </Dropdown.Item>
                    <Dropdown.Item onClick={this.handleToggleAllStatus.bind(this, tabSeason, SeenStatus.seen)}>
                      Marquer la saison comme vue
                    </Dropdown.Item>
                    <Dropdown.Item onClick={this.handleToggleAllStatus.bind(this, tabSeason, SeenStatus.toSee)}>
                      Marquer la saison comme non vue
                    </Dropdown.Item>
                  </Dropdown.Menu>
                </Dropdown>
              </div>
            </div>
          </div>
          <div className="content-bar">
            <p>
              <span className="dt">Genre</span>
              <span className="dd">{this.renderGenres(tvshow.genres)}</span>
            </p>
            <div className="d-flex align-items-start mb-2">
              <p className="synopsis">{selectedSeason?.synopsys || tvshow.synopsys}</p>
            </div>
            <Tabs
              id="season-tabs"
              activeKey={tabSeason}
              onSelect={(tab) => this.setState({ tabSeason: parseFloat(tab || '0') })}
              className="constrained-width"
            >
              {seasons.map((season) => {
                let title = `Saison ${season.seasonNumber > 0 ? season.seasonNumber.toString().padStart(2, '0') : 'inconnue'}`;
                if (season.year) title += ` (${season.year})`;
                return (
                  <Tab
                    eventKey={season.seasonNumber}
                    key={season.seasonNumber}
                    tabClassName="position-relative"
                    className="flex-grow-1"
                    title={
                      <>
                        {title}
                        <span className="d-block fst-italic fs-80pc">
                          {season.episodeCount}
                          &nbsp; épisodes
                        </span>
                      </>
                    }
                  >
                    {tvshow.episodes
                      .filter((e) => e.seasonNumber === season.seasonNumber)
                      .sort((a, b) => a.episodeNumbers[0] - b.episodeNumbers[0])
                      .map((episode) => this.renderEpisode(tvshow, episode))}
                  </Tab>
                );
              })}
            </Tabs>
          </div>
        </div>
        <div className="content-bar">
          <Tabs
            id="cast-similar-tabs"
            activeKey={tabKey}
            onSelect={this.handleChangeTab.bind(this)}
            className="constrained-width"
            mountOnEnter
          >
            <Tab eventKey="cast" title="Casting" tabClassName={selectedSeason?.cast?.length ? '' : 'd-none'}>
              <Casting cast={selectedSeason?.cast} />
            </Tab>
            <Tab eventKey="similar" title="Recommandations">
              <TmdbTvshowRecommandations tvshowId={tvshow.tmdbid} hidden={tabKey !== 'similar'} />
            </Tab>
            <Tab eventKey="trailers" title="Videos">
              <YoutubeVideos search={tvshow.title || ''} />
            </Tab>
          </Tabs>
        </div>
      </div>
    );
  }
}
