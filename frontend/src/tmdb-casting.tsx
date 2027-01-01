import type { Cast } from 'moviedb-promise/dist/request-types';
import React from 'react';

import { PersonCircle } from 'react-bootstrap-icons';
import { ctx } from './common';

type TmdbCastingProps = { cast: Cast[] };
type TmdbCastingState = Record<string, never>;

export default class TmdbCasting extends React.Component<TmdbCastingProps, TmdbCastingState> {
  static defaultProps: { cast: [] };

  constructor(props: TmdbCastingProps) {
    super(props);
    this.state = {};
  }

  handleCastSearch(cast: Cast, evt: React.MouseEvent): void {
    evt.preventDefault();
    ctx.router.navigateTo(`#/tmdb/person/${cast.id}`);
  }

  render(): React.JSX.Element | null {
    const { cast } = this.props;
    if (!cast) {
      return null;
    }
    return (
      <div className="d-flex flex-wrap mt-3">
        {cast?.map((person) => (
          <button
            type="button"
            data-focus-key={`tmdb-casting-1-${person.id}`}
            key={person.id}
            className="cast-card"
            onClick={this.handleCastSearch.bind(this, person)}
            title={`${person.name}\n${person.character ? `en tant que ${person.character}` : '-'}`}
          >
            {person.profile_path ? (
              <img src={`${ctx.tmdbClient?.baseUrl}w185${person.profile_path}`} alt={person.name} />
            ) : (
              <span className="no-profile-picture">
                <PersonCircle size="100%" className="h-auto" aria-hidden="true" />
              </span>
            )}
            <span className="actor">{person.name}</span>
            <span className="character">{person.character ? `en tant que ${person.character}` : '-'}</span>
          </button>
        ))}
      </div>
    );
  }
}
