import type { DbDownload } from '@jellyplay/shared/models/download';
import type { DbUser } from '@jellyplay/shared/models/user';
import React from 'react';
import Badge from 'react-bootstrap/Badge';
import Button from 'react-bootstrap/Button';
import ButtonGroup from 'react-bootstrap/ButtonGroup';
import ButtonToolbar from 'react-bootstrap/ButtonToolbar';
import Container from 'react-bootstrap/Container';
import Form from 'react-bootstrap/Form';
import FormControl from 'react-bootstrap/FormControl';
import InputGroup from 'react-bootstrap/InputGroup';
import Nav from 'react-bootstrap/Nav';
import Navbar from 'react-bootstrap/Navbar';
import Offcanvas from 'react-bootstrap/Offcanvas';
import Spinner from 'react-bootstrap/Spinner';
import { ctx, initContext } from './common';
import Downloads from './downloads';
import Home from './home';
import MovieDetails from './movie-details';
import Movies from './movies';
import { OrderBy } from './order-by';
import type { MatchedRoute } from './router';
import SearchResults from './search-results';
import TmdbMovieDetails from './tmdb-movie-details';
import TmdbPersonDetails from './tmdb-person-details';
import TmdbTvshowDetails from './tmdb-tvshow-details';
import Trendings from './trendings';
import TvshowDetails from './tvshow-details';
import TvShows from './tvshows';
import UserSelection from './user-selection';

const SCAN_POLL_INTERVAL: number = 1000;

type AppProps = Record<string, never>;
const releaseDate = (date: string | number) => new Date(date).toLocaleDateString('fr-FR');
type AppState = {
  clientInfo?: { version: string; published?: string };
  mpvInfo?: { active: number; pending: number };
  mpvBusy?: boolean;
  mpvMessage?: string;
  mpvError?: boolean;
  users: DbUser[];
  optionsVisible: boolean;
  route: MatchedRoute;
  orderBy: OrderBy;
  search: string;
  searchInputValue: string;
  scanning: boolean;
  scanLogs: string;
  downloadCount: number;
};

export default class App extends React.Component<AppProps, AppState> {
  constructor(props: AppProps) {
    super(props);
    this.handleEventWillNavigate = this.handleEventWillNavigate.bind(this);
    const orderBy = (localStorage.getItem('orderBy') || 'addedDesc') as OrderBy;
    this.state = {
      users: [],
      optionsVisible: false,
      route: { name: 'home' },
      orderBy,
      search: '',
      searchInputValue: '',
      scanning: false,
      scanLogs: '',
      downloadCount: 0,
    };
    ctx.router.add('home', '/home');
    ctx.router.add('movies', '/movies');
    ctx.router.add('tmdb-movie-details', '/tmdb/movie/:id');
    ctx.router.add('tmdb-tvshow-details', '/tmdb/tvshow/:id');
    ctx.router.add('tmdb-person-details', '/tmdb/person/:id');
    ctx.router.add('movie-details', '/movie/:id');
    ctx.router.add('tvshows', '/tvshows');
    ctx.router.add('tvshow-details', '/tvshow/:id');
    ctx.router.add('trendings', '/trendings');
    ctx.router.add('downloads', '/downloads');
  }

  private initialized = false;
  componentDidMount() {
    if (!this.initialized) {
      this.initialized = true;
      ctx.apiClient.getConfig().then((json) => {
        initContext(json.config);
        localStorage.setItem('userName', json.userName);
        ctx.apiClient.getUsers().then((users) => {
          let user: DbUser | undefined;
          for (const u of users) {
            if (u.name === json.userName) {
              user = u;
            }
          }
          ctx.user = user;
          document.body.classList.toggle('simplified-ui', !!user?.simplifiedUI);
          this.setState({ users });
        });
      });
      ctx.apiClient.getScanProgress(0).then((status) => {
        this.setState({ scanning: !status.finished, scanLogs: status.logs });
        this.initPollScan(status.finished);
      });
      ctx.apiClient.getDownloads().then((downloads) => {
        this.updateNewDownloadCount(downloads);
      });
    }

    // l'événement "search" n'est pas géré par FormControl => on se replie sur du vanillaJS
    document
      ?.getElementById('search-input')
      ?.addEventListener('search', (evt) =>
        this.setState({ search: (evt.currentTarget as HTMLInputElement).value || '' }),
      );
    document
      ?.getElementById('search-input2')
      ?.addEventListener('search', (evt) =>
        this.setState({ search: (evt.currentTarget as HTMLInputElement).value || '' }),
      );
    ctx.eventBus.on('hash-changed', this.handleEventHashChanged);
    ctx.eventBus.on('set-search', this.handleEventSetSearch);
    ctx.eventBus.on('will-navigate-app', this.handleEventWillNavigate);
    ctx.eventBus.on('downloads-fetched', (data) => this.updateNewDownloadCount(data.downloads));
  }

  componentWillUnmount() {
    ctx.eventBus.detach('hash-changed', this.handleEventHashChanged);
    ctx.eventBus.detach('will-navigate-app', this.handleEventWillNavigate);
    ctx.eventBus.off('downloads-fetched');
  }

  handleEventHashChanged = (data: { route: MatchedRoute }): void => {
    if (data.route.state?.search) {
      this.setState({ search: data.route.state.search, searchInputValue: data.route.state.search });
    }
    this.setState(data);
  };

  handleEventSetSearch = (data: { search: string }): void => {
    if (data.search) {
      this.setState({ search: data.search, searchInputValue: data.search });
    }
  };

  handleEventWillNavigate(): void {
    const { search } = this.state;
    if (search) {
      ctx.router.saveState({ search });
      this.setState({ search: '', searchInputValue: '' });
    }
  }

  handleOptionsToggle(isVisible: boolean): void {
    this.setState({ optionsVisible: isVisible });
    if (!isVisible) return;
    const { mpvBusy } = this.state;
    window.electronAPI
      ?.getClientInfo?.()
      .then((clientInfo) => this.setState({ clientInfo }))
      .catch(() => this.setState({ clientInfo: undefined }));
    if (!mpvBusy && window.electronAPI?.getMpvInfo) this.updateMpv('status');
  }

  handleUserSelected(user?: DbUser): void {
    ctx.user = user;
    document.body.classList.toggle('simplified-ui', !!user?.simplifiedUI);
    this.forceUpdate();
    localStorage.setItem('userName', user ? user.name : 'none');
  }

  handleOrderClick(orderBy: OrderBy): void {
    localStorage.setItem('orderBy', orderBy);
    this.setState({ orderBy, optionsVisible: false });
  }

  handleSearchChange = (evt: React.ChangeEvent<HTMLInputElement>): void => {
    this.setState({ searchInputValue: evt.target.value });
  };

  handleSearchKeyDown = (evt: React.KeyboardEvent<HTMLInputElement>): void => {
    if (evt.key === 'Enter') {
      const { searchInputValue } = this.state;
      this.setState({ search: searchInputValue });
      evt.preventDefault();
      evt.stopPropagation();
    }
  };

  handleSearchClick = (evt: React.MouseEvent<HTMLButtonElement>): void => {
    const { searchInputValue } = this.state;
    this.setState({ search: searchInputValue });
    evt.preventDefault();
  };

  handleServerClick(host: string, evt: React.MouseEvent<HTMLButtonElement>): void {
    document.location.href = `http://${host}/frontend/`;
    evt.preventDefault();
  }

  handleScanClick(evt: React.MouseEvent<HTMLButtonElement>): void {
    evt.preventDefault();
    const { scanning } = this.state;
    if (!scanning) {
      ctx.apiClient.scanNow().then((status) => {
        this.setState({ optionsVisible: true, scanning: !status.finished, scanLogs: status.logs });
        this.initPollScan(status.finished);
      });
    }
  }

  async updateMpv(action: 'status' | 'check' | 'apply') {
    const api = window.electronAPI;
    this.setState({ mpvBusy: true, mpvMessage: '', mpvError: false });
    let failed = false;
    try {
      if (action === 'apply') {
        if (!api.applyMpvUpdate) throw new Error('MPV unavailable');
        await api.applyMpvUpdate();
      }
      if (action === 'check') {
        if (!api.checkForMpvUpdates) throw new Error('MPV unavailable');
        await api.checkForMpvUpdates();
      }
    } catch (error) {
      failed = true;
      let mpvMessage = 'Échec de la recherche ou du téléchargement de MPV. Réessayez plus tard.';
      if (action === 'apply') {
        mpvMessage = String(error).includes('MPV_PLAYING')
          ? 'Lecture en cours. Fermez MPV puis réessayez.'
          : 'Impossible d’appliquer la mise à jour. Vérifiez que MPV est fermé puis réessayez.';
      }
      this.setState({ mpvError: true, mpvMessage });
    }
    try {
      if (!api.getMpvInfo) throw new Error('MPV unavailable');
      const mpvInfo = await api.getMpvInfo();
      this.setState({ mpvInfo });
      if (!failed && action !== 'status') {
        this.setState({
          mpvMessage:
            action === 'apply'
              ? 'MPV mis à jour.'
              : mpvInfo.pending
                ? 'Mise à jour MPV prête à installer.'
                : 'MPV est à jour.',
        });
      }
    } catch {
      this.setState({
        mpvInfo: undefined,
        mpvError: true,
        mpvMessage: 'Impossible de lire la version de MPV. Rouvrez ce panneau pour réessayer.',
      });
    } finally {
      this.setState({ mpvBusy: false });
    }
  }

  initPollScan(finished: boolean) {
    if (finished) {
      ctx.apiClient.clearCache();
      this.setState({ optionsVisible: false });
    } else {
      setTimeout(this.pollScanProgress.bind(this), SCAN_POLL_INTERVAL);
    }
  }

  pollScanProgress() {
    const { scanLogs } = this.state;
    ctx.apiClient.getScanProgress(scanLogs.length).then((status) => {
      this.setState({ scanning: !status.finished, scanLogs: scanLogs + status.logs });
      this.initPollScan(status.finished);
    });
  }

  updateNewDownloadCount(downloads: DbDownload[]): void {
    this.setState({ downloadCount: downloads.filter((d) => !d.imported && !d.ignored).length });
  }

  render(): React.JSX.Element {
    const {
      users,
      route,
      orderBy,
      search,
      searchInputValue,
      scanning,
      scanLogs,
      optionsVisible,
      downloadCount,
      clientInfo,
      mpvInfo,
      mpvBusy,
      mpvMessage,
      mpvError,
    } = this.state;
    let content: React.JSX.Element = <div />;
    if (!users.length) {
      content = (
        <div className="d-flex justify-content-center mt-5">
          <div className="spinner-border text-light" />
        </div>
      );
    } else if (!ctx.user) {
      content = <UserSelection users={users} onValidation={this.handleUserSelected.bind(this)} />;
    } else if (route.name === 'home') {
      content = <Home />;
    } else if (route.name === 'movies') {
      content = <Movies orderBy={orderBy} />;
    } else if (route.name === 'movie-details' && route.id) {
      content = <MovieDetails movieId={route.id} />;
    } else if (route.name === 'tmdb-movie-details' && route.id) {
      content = <TmdbMovieDetails movieId={route.id} />;
    } else if (route.name === 'tvshows') {
      content = <TvShows orderBy={orderBy} />;
    } else if (route.name === 'tvshow-details' && route.id) {
      content = <TvshowDetails tvshowId={route.id} />;
    } else if (route.name === 'tmdb-tvshow-details' && route.id) {
      content = <TmdbTvshowDetails tvshowId={route.id} />;
    } else if (route.name === 'tmdb-person-details' && route.id) {
      content = <TmdbPersonDetails personId={route.id} />;
    } else if (route.name === 'trendings') {
      content = <Trendings users={users} />;
    } else if (route.name === 'downloads') {
      content = <Downloads />;
    }

    const offcanvas: React.JSX.Element = (
      <Offcanvas
        id="offcanvasNavbar-expand"
        aria-labelledby="offcanvasNavbarLabel-expand"
        placement="end"
        show={optionsVisible}
        onHide={this.handleOptionsToggle.bind(this, false)}
      >
        <Offcanvas.Header closeButton>
          <Offcanvas.Title>
            {ctx.user ? (
              <a
                href="jellyplay://logform"
                style={{ textDecoration: 'none' }}
                onClick={undefined /* this.handleUserSelected.bind(this, undefined) */}
                className="d-sm-none me-3"
              >
                <img src={`/images/users/${ctx.user.name}.svg`} alt={ctx.user.name} width="36" className="ms-3" />
              </a>
            ) : null}
            Jellyplay
          </Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body>
          <ButtonToolbar className="mb-3 simplified-ui-hidden d-sm-none">
            <ButtonGroup className="flex-fill">
              <a href="#/trendings" className="btn btn-outline-secondary">
                Tendances
              </a>
              <a href="#/downloads" className="btn btn-outline-secondary">
                Téléchargements
              </a>
            </ButtonGroup>
          </ButtonToolbar>
          <InputGroup className="d-md-none">
            <FormControl
              id="search-input2"
              type="search"
              placeholder="Recherche"
              autoComplete="off"
              value={searchInputValue}
              onChange={this.handleSearchChange.bind(this)}
              onKeyDown={this.handleSearchKeyDown.bind(this)}
            />
            <Button variant="dark" style={{ lineHeight: '18px' }} onClick={this.handleSearchClick.bind(this)}>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                fill="currentColor"
                className="bi bi-search"
                viewBox="0 0 16 16"
              >
                <title>Rechercher</title>
                <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001q.044.06.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1 1 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0" />
              </svg>
            </Button>
          </InputGroup>
          <hr className="d-md-none" />
          <Offcanvas.Title>Tri</Offcanvas.Title>
          <ButtonToolbar className="mb-3">
            <Form.Label className="label-aligned">Date d&apos;ajout</Form.Label>
            <ButtonGroup className="flex-fill">
              <Button
                variant={orderBy === OrderBy.addedDesc ? 'secondary' : 'outline-secondary'}
                onClick={this.handleOrderClick.bind(this, OrderBy.addedDesc)}
              >
                + Récent
              </Button>
              <Button
                variant={orderBy === OrderBy.addedAsc ? 'secondary' : 'outline-secondary'}
                onClick={this.handleOrderClick.bind(this, OrderBy.addedAsc)}
              >
                + Ancien
              </Button>
            </ButtonGroup>
          </ButtonToolbar>
          <ButtonToolbar className="mb-3">
            <Form.Label className="label-aligned">Titre</Form.Label>
            <ButtonGroup className="flex-fill">
              <Button
                variant={orderBy === OrderBy.titleAsc ? 'secondary' : 'outline-secondary'}
                onClick={this.handleOrderClick.bind(this, OrderBy.titleAsc)}
              >
                A &ndash; Z
              </Button>
              <Button
                variant={orderBy === OrderBy.titleDesc ? 'secondary' : 'outline-secondary'}
                onClick={this.handleOrderClick.bind(this, OrderBy.titleDesc)}
              >
                Z &ndash; A
              </Button>
            </ButtonGroup>
          </ButtonToolbar>
          <ButtonToolbar className="mb-3">
            <Form.Label className="label-aligned">Nom de fichier</Form.Label>
            <ButtonGroup className="flex-fill">
              <Button
                variant={orderBy === OrderBy.filenameAsc ? 'secondary' : 'outline-secondary'}
                onClick={this.handleOrderClick.bind(this, OrderBy.filenameAsc)}
              >
                A &ndash; Z
              </Button>
              <Button
                variant={orderBy === OrderBy.filenameDesc ? 'secondary' : 'outline-secondary'}
                onClick={this.handleOrderClick.bind(this, OrderBy.filenameDesc)}
              >
                Z &ndash; A
              </Button>
            </ButtonGroup>
          </ButtonToolbar>
          <ButtonToolbar className="mb-3">
            <Form.Label className="label-aligned">Année</Form.Label>
            <ButtonGroup className="flex-fill">
              <Button
                variant={orderBy === OrderBy.yearDesc ? 'secondary' : 'outline-secondary'}
                onClick={this.handleOrderClick.bind(this, OrderBy.yearDesc)}
              >
                + Récent
              </Button>
              <Button
                variant={orderBy === OrderBy.yearAsc ? 'secondary' : 'outline-secondary'}
                onClick={this.handleOrderClick.bind(this, OrderBy.yearAsc)}
              >
                + Ancien
              </Button>
            </ButtonGroup>
          </ButtonToolbar>
          <div className={ctx.user?.admin ? '' : 'd-none'}>
            <hr />
            <Offcanvas.Title>Admin</Offcanvas.Title>
            <ButtonToolbar className="my-3">
              <ButtonGroup className="flex-fill">
                <Button
                  variant={document.location.host === '127.0.0.1:3000' ? 'secondary' : 'outline-secondary'}
                  onClick={this.handleServerClick.bind(this, '127.0.0.1:3000')}
                >
                  127.0.0.1:3000
                </Button>
                <Button
                  variant={document.location.host === 'nas.colors.ovh:3000' ? 'secondary' : 'outline-secondary'}
                  onClick={this.handleServerClick.bind(this, 'nas.colors.ovh:3000')}
                >
                  nas.colors.ovh:3000
                </Button>
              </ButtonGroup>
            </ButtonToolbar>
            <ButtonToolbar className={`my-3${window.electronAPI ? '' : ' d-none'}`}>
              <ButtonGroup className="flex-fill">
                <Button
                  variant="outline-secondary"
                  onClick={() => {
                    window.electronAPI.checkForUpdates();
                    this.setState({ optionsVisible: false });
                  }}
                >
                  Rech. màj Jellyplay
                  {clientInfo && (
                    <small className="d-block">
                      v{clientInfo.version}
                      {clientInfo.published && ` · ${releaseDate(clientInfo.published)}`}
                    </small>
                  )}
                </Button>
                <Button
                  variant={mpvInfo?.pending ? 'outline-success' : 'outline-secondary'}
                  disabled={
                    mpvBusy || !window.electronAPI?.checkForMpvUpdates || (!!window.electronAPI?.getMpvInfo && !mpvInfo)
                  }
                  onClick={() =>
                    window.electronAPI.getMpvInfo
                      ? this.updateMpv(mpvInfo?.pending ? 'apply' : 'check')
                      : window.electronAPI.checkForMpvUpdates?.()
                  }
                >
                  {mpvBusy && <Spinner size="sm" animation="border" className="me-1" />}
                  {mpvInfo?.pending ? 'Appliquer la màj MPV' : 'Rech. màj MPV'}
                  {mpvInfo && <small className="d-block">Installée :{releaseDate(mpvInfo.active)}</small>}
                  {!!mpvInfo?.pending && <small className="d-block">Prête :{releaseDate(mpvInfo.pending)}</small>}
                </Button>
              </ButtonGroup>
            </ButtonToolbar>
            {mpvMessage && (
              <p role="status" className={mpvError ? 'text-danger' : 'text-success'}>
                {mpvMessage}
              </p>
            )}
            <ButtonToolbar className="my-3">
              <Button
                variant="outline-secondary"
                className={`flex-fill${ctx.user?.admin && !scanning ? '' : ' disabled'}`}
                onClick={this.handleScanClick.bind(this)}
              >
                Scanner la bibliothèque
              </Button>
              <Spinner animation="border" role="status" className={scanning ? 'ms-3' : 'd-none'} />
            </ButtonToolbar>
            <div className="overflow-auto" style={{ height: '400px' }}>
              <pre>{scanLogs}</pre>
            </div>
          </div>
        </Offcanvas.Body>
      </Offcanvas>
    );

    return (
      <>
        <Navbar variant="dark" fixed="top" id="navbar">
          <Container fluid>
            <Nav className="me-auto">
              <Nav.Link href="#/home" active={route.name === 'home' && !search} style={{ lineHeight: '18px' }}>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  fill="currentColor"
                  className="bi bi-house-door-fill"
                  viewBox="0 0 16 16"
                >
                  <title>Accueil</title>
                  <path d="M6.5 14.5v-3.505c0-.245.25-.495.5-.495h2c.25 0 .5.25.5.5v3.5a.5.5 0 0 0 .5.5h4a.5.5 0 0 0 .5-.5v-7a.5.5 0 0 0-.146-.354L13 5.793V2.5a.5.5 0 0 0-.5-.5h-1a.5.5 0 0 0-.5.5v1.293L8.354 1.146a.5.5 0 0 0-.708 0l-6 6A.5.5 0 0 0 1.5 7.5v7a.5.5 0 0 0 .5.5h4a.5.5 0 0 0 .5-.5z" />
                </svg>
              </Nav.Link>
              <Nav.Link href="#/movies" active={route.name === 'movies' && !search}>
                Films
              </Nav.Link>
              <Nav.Link href="#/tvshows" active={route.name === 'tvshows' && !search}>
                Séries
              </Nav.Link>
              <Nav.Link
                href="#/trendings"
                active={route.name === 'trendings' && !search}
                className="simplified-ui-hidden d-none d-sm-block"
              >
                Tendances
              </Nav.Link>
              <Nav.Link
                href="#/downloads"
                active={route.name === 'downloads' && !search}
                className="simplified-ui-hidden d-none d-sm-block"
              >
                Téléchargements
                {downloadCount > 0 ? (
                  <Badge pill bg="primary" className="ms-2">
                    {downloadCount}
                  </Badge>
                ) : null}
              </Nav.Link>
            </Nav>
            <Form className="d-flex">
              <InputGroup className="d-none d-md-flex">
                <FormControl
                  id="search-input"
                  type="search"
                  placeholder="Recherche"
                  autoComplete="off"
                  value={searchInputValue}
                  onChange={this.handleSearchChange.bind(this)}
                  onKeyDown={this.handleSearchKeyDown.bind(this)}
                />
                <Button variant="dark" style={{ lineHeight: '18px' }} onClick={this.handleSearchClick.bind(this)}>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    fill="currentColor"
                    className="bi bi-search"
                    viewBox="0 0 16 16"
                  >
                    <title>Rechercher</title>
                    <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001q.044.06.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1 1 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0" />
                  </svg>
                </Button>
              </InputGroup>
              <Button
                variant="dark"
                className="ms-1"
                style={{ lineHeight: '18px' }}
                onClick={this.handleOptionsToggle.bind(this, true)}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  fill="currentColor"
                  className="bi bi-three-dots-vertical"
                  viewBox="0 0 16 16"
                >
                  <title>Options</title>
                  <path d="M9.5 13a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zm0-5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zm0-5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z" />
                </svg>
              </Button>
              {ctx.user ? (
                <a
                  href="jellyplay://logform"
                  style={{ textDecoration: 'none' }}
                  onClick={undefined /* this.handleUserSelected.bind(this, undefined) */}
                  className="d-none d-sm-block"
                >
                  <img src={`/images/users/${ctx.user.name}.svg`} alt={ctx.user.name} width="36" className="ms-3" />
                </a>
              ) : null}
            </Form>
            {offcanvas}
          </Container>
        </Navbar>
        <div style={{ paddingTop: '56px' }}>
          {search ? (
            <SearchResults query={search} onClose={() => this.setState({ search: '', searchInputValue: '' })} />
          ) : (
            content
          )}
        </div>
      </>
    );
  }
}
