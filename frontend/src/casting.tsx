import type { Cast, DbCredit } from '@jellyplay/shared/models/credit';
import React from 'react';
import { PersonCircle } from 'react-bootstrap-icons';
import { ctx } from './common';

type CastingProps = { cast: Cast[] };
type CastingState = { credits: DbCredit[] };

export default class Casting extends React.Component<CastingProps, CastingState> {
  static defaultProps: { cast: [] };

  constructor(props: CastingProps) {
    super(props);
    this.state = { credits: [] };
    ctx.apiClient.getCredits().then((credits) => this.setState({ credits }));
  }

  handleCreditSearch(credit: DbCredit, evt: React.MouseEvent): void {
    evt.preventDefault();
    ctx.router.navigateTo(`#/tmdb/person/${credit.tmdbid}`);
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

  render(): React.JSX.Element | null {
    const { cast } = this.props;
    if (!cast) {
      return null;
    }
    return (
      <div className="d-flex flex-wrap mt-3">
        {cast.map((role) => {
          const credit = this.getCredit(role.tmdbid);
          return credit ? (
            <button
              type="button"
              data-focus-key={`casting-1-${credit.tmdbid}`}
              key={credit.tmdbid}
              className="cast-card"
              onClick={this.handleCreditSearch.bind(this, credit)}
              title={`${credit.name}\n${role.character ? `en tant que ${role.character}` : '-'}`}
            >
              {credit.profilePath ? (
                <img src={`/images/profiles_w185${credit.profilePath}`} alt={credit.name} />
              ) : (
                <span className="no-profile-picture">
                  <PersonCircle size="100%" className="h-auto" aria-hidden="true" />
                </span>
              )}
              <span className="actor">{credit.name}</span>
              <span className="character">{role.character ? `en tant que ${role.character}` : '-'}</span>
            </button>
          ) : null;
        })}
      </div>
    );
  }
}
