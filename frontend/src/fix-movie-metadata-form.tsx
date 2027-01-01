import type { DbMovie } from '@jellyplay/shared/models/movie';
import type { MovieResult } from 'moviedb-promise/dist/request-types';
import React from 'react';
import Button from 'react-bootstrap/Button';
import Col from 'react-bootstrap/Col';
import Form from 'react-bootstrap/Form';
import InputGroup from 'react-bootstrap/InputGroup';
import Row from 'react-bootstrap/Row';
import Spinner from 'react-bootstrap/Spinner';
import { XLg } from 'react-bootstrap-icons';

import { ctx } from './common';

type FixMovieMetadataFormProps = {
  movie: DbMovie;
  onClose: (movie?: DbMovie) => void;
};
type FixMovieMetadataFormState = {
  title: string;
  year: string;
  candidates?: MovieResult[];
  updating: boolean;
};

export default class FixMovieMetadataForm extends React.Component<
  FixMovieMetadataFormProps,
  FixMovieMetadataFormState
> {
  constructor(props: FixMovieMetadataFormProps) {
    super(props);
    const { movie } = this.props;
    this.state = {
      title: '',
      year: '',
      updating: false,
    };
    ctx.apiClient
      .parseFilename(movie.filename)
      .then((data) => this.setState({ title: data.title, year: data.year || '' }, this.handleSearchClick.bind(this)));
  }

  handleTitleChange(evt: React.ChangeEvent<HTMLInputElement>): void {
    this.setState({ title: evt.target.value });
  }

  handleYearChange(evt: React.ChangeEvent<HTMLInputElement>): void {
    this.setState({ year: evt.target.value });
  }

  handleClearYear(evt: React.MouseEvent<HTMLButtonElement>): void {
    this.setState({ candidates: undefined, year: '' }, this.handleSearchClick.bind(this));
    evt.preventDefault();
  }

  async handleCandidateClick(candidate: MovieResult, evt: React.MouseEvent<HTMLElement>): Promise<void> {
    this.setState({ updating: true });
    const { onClose } = this.props;
    let { movie } = this.props;
    if (candidate.id) {
      movie = await ctx.apiClient.fixMovieMetadata(movie.filename, candidate.id);
    }
    onClose(movie);
    evt.preventDefault();
  }

  async handleSearchClick(evt?: React.MouseEvent<HTMLButtonElement>): Promise<void> {
    if (evt) {
      evt.preventDefault();
    }
    const { title, year } = this.state;
    const candidates: MovieResult[] | undefined = await ctx.tmdbClient.getMovieCandidates(title, year);
    this.setState({ candidates });
  }

  handleCancelClick(evt: React.MouseEvent<HTMLButtonElement>): void {
    const { onClose } = this.props;
    onClose();
    evt.preventDefault();
  }

  render(): React.JSX.Element {
    const { candidates, title, updating, year } = this.state;
    const { movie } = this.props;
    if (updating) {
      return (
        <div className="d-flex justify-content-center mt-5">
          Mise à jour des métadonnées &emsp;
          <Spinner animation="border" variant="light" />
        </div>
      );
    }
    let candidatesElement: React.JSX.Element = (
      <div className="d-flex justify-content-center mt-5">
        <Spinner animation="border" variant="light" />
      </div>
    );
    if (candidates && candidates.length === 0) {
      candidatesElement = <p className="text-muted">Aucun résultat</p>;
    } else if (candidates && candidates.length > 0) {
      candidatesElement = (
        <div className="d-flex flex-wrap justify-content-evenly mt-3">
          {candidates.map((candidate) => (
            <button
              type="button"
              data-focus-key={`fix-movie-metadata-form-1-${candidate.id}`}
              key={candidate.id}
              className="media-card movie"
              onClick={this.handleCandidateClick.bind(this, candidate)}
            >
              <span
                className="poster"
                style={{ backgroundImage: `url(${ctx.tmdbClient.baseUrl}w342${candidate.poster_path})` }}
              />
              <span className="title">{candidate.title}</span>
              <span className="infos d-flex justify-content-between">
                <span className="year">{candidate.release_date?.substring(0, 4)}</span>
                <span className="duration" onClick={(evt) => evt.stopPropagation()}>
                  id
                  {candidate.id}
                </span>
              </span>
            </button>
          ))}
        </div>
      );
    }
    return (
      <>
        <h4 className="mx-3 my-5">{movie.filename}</h4>
        <Form className="m-3">
          <Row className="justify-content-md-center">
            <Col>
              <InputGroup className="mb-2">
                <InputGroup.Text>Titre</InputGroup.Text>
                <Form.Control value={title} onChange={this.handleTitleChange.bind(this)} />
              </InputGroup>
            </Col>
            <Col md="auto">
              <InputGroup className="mb-2">
                <InputGroup.Text>Année</InputGroup.Text>
                <Form.Control value={year} onChange={this.handleYearChange.bind(this)} style={{ width: '4rem' }} />
                <Button
                  variant="outline-secondary"
                  aria-label="Effacer l’année"
                  onClick={this.handleClearYear.bind(this)}
                >
                  <XLg size={20} aria-hidden="true" />
                </Button>
              </InputGroup>
            </Col>
            <Col md="auto">
              <Button type="submit" className="mb-2" onClick={this.handleSearchClick.bind(this)}>
                Rechercher
              </Button>
              <Button variant="link" className="mb-2" data-cancel="" onClick={this.handleCancelClick.bind(this)}>
                Annuler
              </Button>
            </Col>
          </Row>
        </Form>
        {candidatesElement}
      </>
    );
  }
}
