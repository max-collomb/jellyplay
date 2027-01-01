import { MediaType } from '@jellyplay/shared/enums';
import type { DbUser } from '@jellyplay/shared/models/user';
import type { DbWish, UserWish } from '@jellyplay/shared/models/wish';
import type { MovieResult, TvResult } from 'moviedb-promise/dist/request-types';
import React from 'react';
import Button from 'react-bootstrap/Button';
import ButtonGroup from 'react-bootstrap/ButtonGroup';
import Card from 'react-bootstrap/Card';
import { CameraVideo, Display, XCircleFill } from 'react-bootstrap-icons';

import { ctx } from './common';
import Rating from './rating';
import type { Trending } from './tmdb-client';

type TrendingProps = {
  users: DbUser[];
};
type TrendingState = {
  wishes?: DbWish[];
  trending?: Trending;
  trendingTimeWindow: 'day' | 'week';
};

export default class Trendings extends React.Component<TrendingProps, TrendingState> {
  constructor(props: TrendingProps) {
    super(props);
    this.state = {
      trendingTimeWindow: localStorage.getItem('trendingTimeWindow') === 'day' ? 'day' : 'week',
    };
    this.refreshWishes();
    // ctx.eventBus.replace('will-navigate', ctx.router.saveScrollPosition.bind(ctx.router));
  }

  componentDidMount(): void {
    this.refreshTrending();
  }

  componentDidUpdate() {
    // if (prevState.movies.length === 0 && movies.length > 0) {
    //   ctx.router.restoreScrollPosition();
    // }
    if (ctx.apiClient.needRefresh('wishes')) {
      this.refreshWishes();
    }
  }

  handleWishClick(url: string, evt: React.MouseEvent<HTMLButtonElement>): void {
    evt.preventDefault();
    ctx.router.navigateTo(url);
  }

  async handleDeleteWishClick(id: number, username: string, evt: React.MouseEvent<HTMLButtonElement>): Promise<void> {
    evt.preventDefault();
    if (ctx.user) {
      await ctx.apiClient.removeFromWishList(id, username);
      const wishes = await ctx.apiClient.getWishes();
      this.setState({ wishes });
    }
  }

  handleTrendingTimeWindowClick(timeWidow: 'day' | 'week'): void {
    localStorage.setItem('trendingTimeWindow', timeWidow);
    this.setState({ trendingTimeWindow: timeWidow, trending: undefined }, this.refreshTrending.bind(this));
  }

  refreshWishes(): void {
    ctx.apiClient.getWishes().then((wishes) => {
      this.setState({ wishes });
    });
  }

  async refreshTrending() {
    const { trendingTimeWindow } = this.state;
    this.setState({ trending: await ctx.tmdbClient.getTrending(trendingTimeWindow) });
  }

  render(): React.JSX.Element {
    const { wishes, trending, trendingTimeWindow } = this.state;
    const { users } = this.props;

    let wishesJsx: React.JSX.Element | null = null;
    if (wishes && users) {
      const wishesByUser: Record<string, DbWish[]> = {};
      for (const user of users) {
        wishesByUser[user.name] =
          wishes?.filter((w) => !!w.users.find((wu) => wu.userName === user.name)).reverse() || [];
      }
      wishesJsx = (
        <>
          <h4 className="section-title">Listes d&apos;envies</h4>
          <div className="d-flex flex-wrap -justify-content-evenly mt-3">
            {users.map((user) => (
              <Card className="wishlist-card" key={user.name}>
                <Card.Body>
                  <Card.Title>
                    <img src={`/images/users/${user.name}.svg`} alt={user.name} width="24" className="me-3" />
                    <span className="text-uppercase">{user.name}</span>
                  </Card.Title>
                  <div className={wishesByUser[user.name].length === 0 ? 'mb-3' : 'mb-3 d-none'}>Aucun élément</div>
                  {wishesByUser[user.name].map((wish: DbWish) => (
                    <div className="d-flex mt-3" key={wish.tmdbid}>
                      <Button
                        variant="dark"
                        className="d-block flex-grow-1 wish-link text-start"
                        key={wish.tmdbid}
                        onClick={this.handleWishClick.bind(
                          this,
                          `#/tmdb/${wish.type}/${wish.tmdbid}/state/${JSON.stringify({ tabKey: 'cast' })}`,
                        )}
                      >
                        {wish.title}
                        <span className="year">{wish.year}</span>
                        <br />
                        {wish.type === MediaType.movie ? (
                          <CameraVideo size={16} title="Vidéos" />
                        ) : (
                          <Display size={16} title="Affichage" />
                        )}
                        &emsp;
                        <span className="added">
                          Ajouté le&nbsp;
                          {new Date(
                            (wish.users.find((wu) => wu.userName === user.name) as UserWish).added,
                          ).toLocaleDateString()}
                        </span>
                      </Button>
                      <Button
                        variant="danger"
                        onClick={this.handleDeleteWishClick.bind(this, wish.tmdbid, user.name)}
                        className={ctx.user?.admin || ctx.user?.name === user.name ? '' : 'd-none'}
                        title="Supprimer de la liste d'envies"
                      >
                        <XCircleFill size={24} title="Fermer" />
                      </Button>
                    </div>
                  ))}
                </Card.Body>
              </Card>
            ))}
          </div>
        </>
      );
    }

    let trendingJsx: React.JSX.Element | null = null;
    if (trending) {
      trendingJsx = (
        <>
          <h4 className="section-title">
            Tendances &ndash; films
            <ButtonGroup className="ms-5">
              <Button
                variant={trendingTimeWindow === 'day' ? 'secondary' : 'outline-secondary'}
                onClick={this.handleTrendingTimeWindowClick.bind(this, 'day')}
              >
                Aujourd&#39;hui
              </Button>
              <Button
                variant={trendingTimeWindow === 'week' ? 'secondary' : 'outline-secondary'}
                onClick={this.handleTrendingTimeWindowClick.bind(this, 'week')}
              >
                Cette semaine
              </Button>
            </ButtonGroup>
          </h4>
          <div className="d-flex flex-wrap -justify-content-evenly mt-3">
            {trending.movies.map((movie: MovieResult) => (
              <button
                type="button"
                data-focus-key={`trendings-1-${movie.id}`}
                key={movie.id}
                className="media-card movie"
                onClick={(evt: React.MouseEvent) => {
                  evt.preventDefault();
                  ctx.router.navigateTo(`#/tmdb/movie/${movie.id}/state/${JSON.stringify({ tabKey: 'cast' })}`);
                }}
              >
                <span
                  className="poster"
                  style={{ backgroundImage: `url(${ctx.tmdbClient?.baseUrl}w342${movie.poster_path})` }}
                />
                <div>
                  {movie.vote_average ? <Rating value={movie.vote_average} /> : undefined}
                  <div>
                    <span className="title">{movie.title}</span>
                    <span className="infos d-flex justify-content-between">
                      <span className="year">{movie.release_date?.substring(0, 4)}</span>
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
          <h4 className="section-title">
            Tendances &ndash; séries
            <ButtonGroup className="ms-5">
              <Button
                variant={trendingTimeWindow === 'day' ? 'secondary' : 'outline-secondary'}
                onClick={this.handleTrendingTimeWindowClick.bind(this, 'day')}
              >
                Aujourd&#39;hui
              </Button>
              <Button
                variant={trendingTimeWindow === 'week' ? 'secondary' : 'outline-secondary'}
                onClick={this.handleTrendingTimeWindowClick.bind(this, 'week')}
              >
                Cette semaine
              </Button>
            </ButtonGroup>
          </h4>
          <div className="d-flex flex-wrap -justify-content-evenly mt-3">
            {trending.tvshows.map((movie: TvResult) => (
              <button
                type="button"
                data-focus-key={`trendings-2-${movie.id}`}
                key={movie.id}
                className="media-card movie"
                onClick={(evt: React.MouseEvent) => {
                  evt.preventDefault();
                  ctx.router.navigateTo(`#/tmdb/tvshow/${movie.id}/state/${JSON.stringify({ tabKey: 'cast' })}`);
                }}
              >
                <span
                  className="poster"
                  style={{ backgroundImage: `url(${ctx.tmdbClient?.baseUrl}w342${movie.poster_path})` }}
                />
                <div>
                  {movie.vote_average ? <Rating value={movie.vote_average} /> : undefined}
                  <div>
                    <span className="title">{movie.name}</span>
                    <span className="infos d-flex justify-content-between">
                      <span className="year">{movie.first_air_date?.substring(0, 4)}</span>
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </>
      );
    }

    return (
      <>
        {wishesJsx}
        {trendingJsx}
      </>
    );
  }
}
