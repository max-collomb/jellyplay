import type { DbDownload, Quotas, SeedboxFilter, SeedboxTorrent } from '@jellyplay/shared/models/download';
import { isAutoImportActive } from '@jellyplay/shared/models/download';
import React from 'react';
import Button from 'react-bootstrap/Button';
import ButtonGroup from 'react-bootstrap/ButtonGroup';
import Card from 'react-bootstrap/Card';
import Col from 'react-bootstrap/Col';
import Dropdown from 'react-bootstrap/Dropdown';
import Form from 'react-bootstrap/Form';
import ProgressBar from 'react-bootstrap/ProgressBar';
import Row from 'react-bootstrap/Row';
import Spinner from 'react-bootstrap/Spinner';
import Stack from 'react-bootstrap/Stack';
import { ArrowRight, CloudDownload, Download, Eye, EyeSlash, HddRack, Rss, XCircleFill } from 'react-bootstrap-icons';

import { ctx, renderFileSize, renderRelativeTimeString } from './common';
import ImportDownloadForm from './import-download-form';

type GroupedDownloads = {
  [key: string]: DbDownload[];
};

type DownloadsProps = Record<string, never>;
type DownloadsState = {
  downloads?: DbDownload[];
  torrents?: SeedboxTorrent[];
  showAllDownloads: boolean;
  showAllImportButtons: boolean;
  importingDownloads?: DbDownload[];
  autoImportingDownloads: string[];
  quotas?: Quotas;
  filters?: SeedboxFilter[];
};

export default class Downloads extends React.Component<DownloadsProps, DownloadsState> {
  timer: ReturnType<typeof setInterval> | undefined = undefined;

  constructor(props: DownloadsProps) {
    super(props);
    this.state = { showAllDownloads: false, showAllImportButtons: false, autoImportingDownloads: [] };
    this.refreshDownloads();
    ctx.apiClient.getSeedboxQuota().then((quotas) => this.setState({ quotas }));
    ctx.apiClient.getSeedboxFilters().then((filters) => this.setState({ filters }));
  }

  componentDidMount(): void {
    this.timer = setInterval(this.refreshDownloads.bind(this), 3000);
  }

  componentDidUpdate() {
    if (ctx.apiClient.needRefresh('downloads')) {
      this.refreshDownloads();
    }
  }

  componentWillUnmount(): void {
    clearInterval(this.timer);
  }

  async handleIgnoreDownloadClick(path: string, evt: React.MouseEvent<HTMLButtonElement>): Promise<void> {
    evt.preventDefault();
    await ctx.apiClient.ignoreDownload(path);
    this.refreshDownloads();
  }

  async handleDeleteDownload(path: string, evt: React.MouseEvent<HTMLButtonElement>): Promise<void> {
    evt.preventDefault();
    await ctx.apiClient.deleteDownload(path);
    this.refreshDownloads();
  }

  handleImportDownloadClick(downloads: DbDownload[], evt: React.MouseEvent<HTMLButtonElement>): void {
    evt.preventDefault();
    this.setState({ importingDownloads: downloads });
  }

  async handleAutoImportDownloadClick(downloads: DbDownload[], evt: React.MouseEvent<HTMLElement>): Promise<void> {
    evt.preventDefault();
    const { autoImportingDownloads } = this.state;
    const newImportingDownloads = [];
    for (const download of downloads) {
      if (!autoImportingDownloads.includes(download.path)) {
        autoImportingDownloads.push(download.path);
        newImportingDownloads.push(download);
      }
    }
    this.setState({ autoImportingDownloads });
    for (const download of newImportingDownloads) {
      if (
        (download.autoId?.mediaType === 'movie' || download.autoId?.mediaType === 'tvshow') &&
        download.autoId?.tmdbId
      ) {
        try {
          if (download.autoId?.mediaType === 'movie') {
            const result = await ctx.apiClient.importMovieDownload(
              download.path,
              download.autoId?.tmdbId,
              download.autoId?.year,
              download.autoId?.filename,
              download.autoId?.audience,
            );
            if (result) {
              this.refreshDownloads();
            }
          } /* if (download.autoId?.mediaType === 'tvshow') */ else {
            const result = await ctx.apiClient.importTvshowDownload(
              download.path,
              download.autoId?.tmdbId,
              download.autoId?.filename,
              download.autoId?.audience,
            );
            if (result) {
              this.refreshDownloads();
            }
          }
        } catch (e) {
          alert(e);
        }
      }
    }
    this.setState((state) => ({
      autoImportingDownloads: state.autoImportingDownloads.filter((p) => !downloads.some((d) => d.path === p)),
    }));
    this.refreshDownloads();
  }

  handleImportFormClose(): void {
    this.setState({ importingDownloads: undefined });
    this.refreshDownloads();
  }

  handleRemoveTorrent(hash: string): void {
    ctx.apiClient.removeSeedboxTorrent(hash).then(() => this.refreshDownloads.bind(this));
  }

  async handleSetAudience(
    downloads: DbDownload[],
    audience: number,
    evt: React.MouseEvent<HTMLElement>,
  ): Promise<void> {
    evt.preventDefault();
    const promises = [];
    for (const download of downloads) {
      if (download.autoId) {
        promises.push(ctx.apiClient.setAutoId(download.path, { ...download.autoId, audience }));
      }
    }
    await Promise.all(promises);
    this.refreshDownloads();
  }

  refreshDownloads(): void {
    const { importingDownloads } = this.state;
    if (!importingDownloads) {
      ctx.apiClient.getDownloads().then((downloads) => {
        this.setState({ downloads });
      });
      ctx.apiClient.getSeedboxDownloads().then((torrents) => {
        this.setState({ torrents });
      });
    }
  }

  render(): React.JSX.Element {
    const {
      downloads,
      showAllDownloads,
      showAllImportButtons,
      importingDownloads,
      torrents,
      filters,
      quotas,
      autoImportingDownloads,
    } = this.state;
    if (importingDownloads) {
      return <ImportDownloadForm downloads={importingDownloads} onClose={this.handleImportFormClose.bind(this)} />;
    }

    let seedboxQuotaProgressBar: React.JSX.Element | null = null;
    let nasQuotaProgressBar: React.JSX.Element = <div className="align-self-center flex-grow-1">&nbsp;</div>;
    if (quotas) {
      const seedboxQuotaUsed: number = Math.round(
        100 * ((quotas.seedbox.total - quotas.seedbox.free) / quotas.seedbox.total),
      );
      seedboxQuotaProgressBar = (
        <>
          <div className="align-self-center">{`${renderFileSize(quotas.seedbox.free)} libres sur ${renderFileSize(quotas.seedbox.total)}`}</div>
          <ProgressBar
            variant={seedboxQuotaUsed < 50 ? 'success' : seedboxQuotaUsed < 80 ? 'warning' : 'danger'}
            now={seedboxQuotaUsed}
            label={`${seedboxQuotaUsed}%`}
            className="mx-3 flex-grow-1 align-self-center"
          />
        </>
      );
      const nasQuotaUsed: number = Math.round(100 * ((quotas.nas.total - quotas.nas.free) / quotas.nas.total));
      nasQuotaProgressBar = (
        <>
          <div className="align-self-center">{`${renderFileSize(quotas.nas.free)} libres sur ${renderFileSize(quotas.nas.total)}`}</div>
          <ProgressBar
            variant={nasQuotaUsed < 90 ? 'success' : nasQuotaUsed < 95 ? 'warning' : 'danger'}
            now={nasQuotaUsed}
            label={`${nasQuotaUsed}%`}
            className="mx-3 flex-grow-1 align-self-center"
          />
        </>
      );
    }

    const groupedDownloads: GroupedDownloads = {};
    (downloads || [])
      .filter((dn) => (!dn.ignored && !dn.imported) || showAllDownloads)
      .reverse()
      .forEach((dn) => {
        let prefix: string = dn.path;
        let match = dn.path.match(/(.*?)S\d{1,2}E\d{1,3}(?!\d)/i);
        if (match) {
          prefix = match[1];
        }
        match = dn.path.match(/(.*?)\d{1,2}x\d{2,3}(?!\d)/i);
        if (match) {
          prefix = match[1];
        }
        if (!groupedDownloads[prefix]) {
          groupedDownloads[prefix] = [];
        }
        groupedDownloads[prefix].push(dn);
      });

    const downloadCards: React.JSX.Element[] = [];
    for (const prefix in groupedDownloads) {
      if (Object.hasOwn(groupedDownloads, prefix)) {
        const showImportButton = groupedDownloads[prefix].length === 1 || showAllImportButtons;
        if (groupedDownloads[prefix].length > 1) {
          const groupIsBeingImported = groupedDownloads[prefix].every((dn) => autoImportingDownloads.includes(dn.path));
          const groupCanBeImported = groupedDownloads[prefix].every(
            (dn) => !isAutoImportActive(dn) && dn.finished > 0 && !dn.imported && !dn.ignored,
          );
          const hasAutoId =
            !groupedDownloads[prefix][0].imported &&
            groupedDownloads[prefix][0].autoId &&
            groupedDownloads[prefix][0].autoId?.tmdbId;
          const hasAudience =
            groupedDownloads[prefix][0].autoId?.audience && groupedDownloads[prefix][0].autoId?.audience !== 999;
          const tvshowExists = groupedDownloads[prefix][0].autoId?.tvshowExists === true;
          const path = prefix.startsWith(ctx.config.seedboxPath)
            ? prefix.substring(ctx.config.seedboxPath.length + 1)
            : prefix;
          downloadCards.push(
            <Card className="download-card" key={prefix}>
              <Stack direction="horizontal" gap={3}>
                {hasAutoId && groupCanBeImported && !showAllImportButtons ? (
                  <button
                    type="button"
                    data-focus-key={`downloads-1-${groupedDownloads[prefix][0].autoId?.tmdbId}`}
                    key={groupedDownloads[prefix][0].autoId?.tmdbId}
                    className="media-card movie"
                    onClick={() =>
                      ctx.router.navigateTo(
                        `#/tmdb/${groupedDownloads[prefix][0].autoId?.mediaType}/${groupedDownloads[prefix][0].autoId?.tmdbId}/state/${JSON.stringify({ tabKey: 'cast' })}`,
                      )
                    }
                    title={`${groupedDownloads[prefix][0].autoId?.title} (${groupedDownloads[prefix][0].autoId?.year})\n${groupedDownloads[prefix][0].autoId?.filename}`}
                  >
                    <span
                      className="poster"
                      style={
                        groupedDownloads[prefix][0].autoId?.posterPath
                          ? {
                              backgroundImage: `url(${ctx.tmdbClient?.baseUrl}w92${groupedDownloads[prefix][0].autoId?.posterPath})`,
                            }
                          : { background: 'rgba(255,255,255,0.025)' }
                      }
                    />
                  </button>
                ) : null}
                <Card.Body>
                  <div className="d-flex">
                    <span className="text-truncate text-muted" title={path}>
                      {path}
                    </span>
                  </div>
                  <div className="d-flex mt-3">
                    <span
                      className={`me-3 align-self-center flex-shrink-0${hasAutoId && groupCanBeImported && !showAllImportButtons ? '' : ' d-none'}`}
                    >
                      <ArrowRight size={24} aria-hidden="true" />
                    </span>
                    <span
                      className={`align-self-center flex-grow-1 text-truncate${hasAutoId && groupCanBeImported && !showAllImportButtons ? '' : ' invisible'}`}
                      title={groupedDownloads[prefix][0].autoId?.filename}
                    >
                      {groupedDownloads[prefix][0].autoId?.filename}
                    </span>
                    <div
                      className={`align-self-center pe-2 ${!groupCanBeImported || showAllImportButtons || tvshowExists ? 'd-none' : ''}`}
                    >
                      {[0, 10, 12, 16, 18, 999].map((a) => (
                        <button
                          type="button"
                          disabled={!ctx.user?.admin}
                          key={a}
                          className={`audience-link ${groupedDownloads[prefix][0].autoId?.audience === a ? '' : 'inactive'} p-1${ctx.user?.admin ? '' : ' disabled'}`}
                          onClick={this.handleSetAudience.bind(
                            this,
                            groupIsBeingImported ? [] : groupedDownloads[prefix],
                            a,
                          )}
                        >
                          <img src={`/images/classification/${a}.svg`} alt={`-${a}`} width="20" />
                        </button>
                      ))}
                    </div>
                    <Dropdown as={ButtonGroup}>
                      <Button
                        className="ms-auto align-self-center"
                        disabled={!groupCanBeImported || showAllImportButtons || groupIsBeingImported || !hasAudience}
                        variant="primary"
                        onClick={
                          hasAutoId
                            ? this.handleAutoImportDownloadClick.bind(this, groupedDownloads[prefix])
                            : this.handleImportDownloadClick.bind(this, groupedDownloads[prefix])
                        }
                      >
                        <Download size={16} title="Télécharger" />
                        &ensp;
                        {hasAutoId ? 'Importer' : 'Identifier et importer'}
                        {groupIsBeingImported ? <Spinner animation="border" size="sm" className="ms-2" /> : null}
                      </Button>
                      <Dropdown.Toggle split variant="primary" id="dropdown-custom-3" />
                      <Dropdown.Menu>
                        <Dropdown.Item
                          eventKey="1"
                          onClick={this.handleImportDownloadClick.bind(this, groupedDownloads[prefix])}
                          disabled={!groupCanBeImported || showAllImportButtons}
                        >
                          Identifier et importer
                        </Dropdown.Item>
                        <Dropdown.Item
                          eventKey="2"
                          onClick={() => this.setState({ showAllImportButtons: !showAllImportButtons })}
                        >
                          {showAllImportButtons ? 'Importer par lot' : 'Importer individuellement'}
                        </Dropdown.Item>
                      </Dropdown.Menu>
                    </Dropdown>
                  </div>
                </Card.Body>
              </Stack>
            </Card>,
          );
        }
        for (const download of groupedDownloads[prefix]) {
          let { path } = download;
          if (download.path.startsWith(ctx.config.seedboxPath))
            path = download.path.substring(ctx.config.seedboxPath.length + 1);
          const title = path;
          const isNew = !download.imported && !download.ignored;
          const isIgnored = !download.imported && download.ignored;
          const isBeingImported = autoImportingDownloads.includes(download.path);
          const hasAutoId =
            (groupedDownloads[prefix].length <= 1 || showAllImportButtons) &&
            !download.imported &&
            download.autoId?.tmdbId;
          const tvshowExists = download.autoId?.tvshowExists === true;
          const hasAudience = download.autoId?.audience && download.autoId?.audience !== 999;
          if (path.includes('/')) path = path.substring(path.lastIndexOf('/') + 1);
          downloadCards.push(
            <Card className={`download-card${groupedDownloads[prefix].length > 1 ? ' grouped' : ''}`} key={path}>
              <Stack direction="horizontal">
                {hasAutoId ? (
                  <button
                    type="button"
                    data-focus-key={`downloads-2-${download.autoId?.tmdbId}`}
                    key={download.autoId?.tmdbId}
                    className="media-card movie"
                    onClick={() =>
                      ctx.router.navigateTo(
                        `#/tmdb/${download.autoId?.mediaType}/${download.autoId?.tmdbId}/state/${JSON.stringify({ tabKey: 'cast' })}`,
                      )
                    }
                    title={`${download.autoId?.title} (${download.autoId?.year})\n${download.autoId?.filename}`}
                  >
                    <span
                      className="poster"
                      style={
                        download.autoId?.posterPath
                          ? { backgroundImage: `url(${ctx.tmdbClient?.baseUrl}w92${download.autoId?.posterPath})` }
                          : { background: 'rgba(255,255,255,0.025)' }
                      }
                    />
                  </button>
                ) : null}
                <Card.Body>
                  <div className="d-flex overflow-hidden">
                    <span className="text-truncate" title={title}>
                      {path}
                    </span>
                    <span className={`mx-3 flex-shrink-0${hasAutoId ? '' : ' d-none'}`}>
                      <ArrowRight size={24} aria-hidden="true" />
                    </span>
                    <span
                      className={`text-truncate flex-shrink-0${hasAutoId ? '' : ' d-none'}`}
                      title={download.autoId?.filename}
                    >
                      {download.autoId?.filename}
                    </span>
                  </div>
                  <div className="d-flex mt-3">
                    <span className="align-self-center">{renderFileSize(download.size)}</span>
                    {download.autoImportStatus === 'failed' && isNew && (
                      <span className="ms-3 text-warning">Import automatique échoué</span>
                    )}
                    {isAutoImportActive(download) ? (
                      <span className="ms-3">
                        <Spinner size="sm" animation="border" />{' '}
                        {download.autoImportStatus === 'identifying' ? 'Identification en cours…' : 'Import en cours…'}
                      </span>
                    ) : download.finished < 0 ? (
                      <>
                        <ProgressBar
                          variant="primary"
                          now={download.progress}
                          label={`${download.progress.toFixed(1)}%`}
                          className="flex-grow-1 align-self-center mx-3"
                        />
                        <Button
                          variant="danger"
                          onClick={this.handleDeleteDownload.bind(this, download.path)}
                          title="Supprimer (re-télécharger)"
                          disabled={!ctx.user?.admin}
                        >
                          <XCircleFill size={24} title="Fermer" />
                        </Button>
                      </>
                    ) : (
                      <>
                        <span
                          className="opacity-50 mx-3 flex-grow-1 align-self-center"
                          title={new Date(download.finished).toLocaleString()}
                        >
                          {renderRelativeTimeString(download.finished)}
                        </span>
                        {isIgnored ? (
                          <Button
                            className="ms-auto align-self-center"
                            variant="link"
                            onClick={this.handleIgnoreDownloadClick.bind(this, download.path)}
                          >
                            Importer
                          </Button>
                        ) : (
                          <>
                            <div
                              className={`align-self-center pe-2 ${showImportButton && !tvshowExists && isNew ? '' : 'd-none'}`}
                            >
                              {[0, 10, 12, 16, 18, 999].map((a) => (
                                <button
                                  type="button"
                                  disabled={!ctx.user?.admin}
                                  key={a}
                                  className={`audience-link ${download.autoId?.audience === a ? '' : 'inactive'} p-1${ctx.user?.admin ? '' : ' disabled'}`}
                                  onClick={this.handleSetAudience.bind(this, isBeingImported ? [] : [download], a)}
                                >
                                  <img src={`/images/classification/${a}.svg`} alt={`-${a}`} width="20" />
                                </button>
                              ))}
                            </div>
                            <Dropdown as={ButtonGroup} className={showImportButton ? '' : 'd-none'}>
                              <Button
                                variant="primary"
                                className={isNew ? '' : ' invisible'}
                                disabled={isBeingImported || !hasAudience}
                                onClick={
                                  hasAutoId
                                    ? this.handleAutoImportDownloadClick.bind(this, [download])
                                    : this.handleImportDownloadClick.bind(this, [download])
                                }
                              >
                                <Download size={16} title="Télécharger" />
                                &ensp;
                                {hasAutoId ? 'Importer' : 'Identifier et importer'}
                                {isBeingImported ? <Spinner animation="border" size="sm" className="ms-2" /> : null}
                              </Button>
                              <Dropdown.Toggle split variant="primary" id="dropdown-custom-2" />
                              <Dropdown.Menu>
                                <Dropdown.Item
                                  eventKey="1"
                                  onClick={this.handleImportDownloadClick.bind(this, [download])}
                                  disabled={!isNew}
                                >
                                  Identifier et importer
                                </Dropdown.Item>
                                <Dropdown.Item
                                  eventKey="2"
                                  onClick={this.handleIgnoreDownloadClick.bind(this, download.path)}
                                  disabled={download.imported}
                                >
                                  Ignorer
                                </Dropdown.Item>
                                <Dropdown.Item
                                  eventKey="3"
                                  onClick={this.handleDeleteDownload.bind(this, download.path)}
                                  disabled={!ctx.user?.admin}
                                >
                                  Supprimer (re-télécharger)
                                </Dropdown.Item>
                              </Dropdown.Menu>
                            </Dropdown>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </Card.Body>
              </Stack>
            </Card>,
          );
        }
      }
    }

    return (
      <Row>
        <Col xs={6} className="p-3">
          <div className="border">
            <h5 className="my-3 text-center">
              <CloudDownload size={48} title="Télécharger" color="#555" />
              &emsp;Seedbox
            </h5>
            <Card className="download-card" key="0-refresh">
              <Card.Body style={{ height: '4.5em' }} className="d-flex">
                {seedboxQuotaProgressBar}
              </Card.Body>
            </Card>
            {(torrents || []).map((torrent) => (
              <Card className="download-card seedbox" key={torrent.hash}>
                <Card.Body>
                  <div className="text-truncate" title={torrent.name}>
                    {torrent.name}
                  </div>
                  <div className="d-flex mt-3">
                    <span className="align-self-center">{renderFileSize(torrent.size)}</span>
                    <span
                      className="opacity-50 mx-3 align-self-center"
                      title={new Date(torrent.finished * 1000).toLocaleString()}
                    >
                      {renderRelativeTimeString(torrent.finished * 1000)}
                    </span>
                    {torrent.downloaded < torrent.size ? (
                      <ProgressBar
                        variant="secondary"
                        now={100 * (torrent.downloaded / torrent.size)}
                        label={`${(100 * (torrent.downloaded / torrent.size)).toFixed(1)}%`}
                        className="flex-grow-1 align-self-center mx-3"
                      />
                    ) : (
                      <span className="mx-3 align-self-center flex-grow-1 text-end">
                        ratio&nbsp;
                        <span
                          style={{
                            color:
                              torrent.ratio < 0.5 ? 'red' : torrent.ratio < 1 ? 'rgb(255, 110, 0)' : 'rgb(170, 255, 0)',
                          }}
                        >
                          {torrent.ratio}
                        </span>
                        <Button
                          variant="danger"
                          title="Supprimer"
                          onClick={this.handleRemoveTorrent.bind(this, torrent.hash)}
                          disabled={!ctx.user?.admin}
                          className="ms-3"
                        >
                          <XCircleFill size={16} title="Fermer" />
                        </Button>
                      </span>
                    )}
                  </div>
                </Card.Body>
              </Card>
            ))}
          </div>
          <div className="mt-5 border">
            <h5 className="my-3 text-center">
              <Rss size={48} title="Flux" color="#555" />
              &emsp;Filtres RSS
            </h5>
            {(filters || []).map((filter) => (
              <Card className="download-card seedbox" key={filter.name}>
                <Card.Body>
                  <div className="d-flex mt-3">
                    <div className="text-truncate" title={filter.name}>
                      {filter.name}
                    </div>
                    <div className="mx-3 align-self-center flex-grow-1 text-end">
                      <Form.Check disabled type="switch" checked={filter.enabled === 1} />
                    </div>
                  </div>
                  <div className="opacity-50 text-truncate font-monospace" title={filter.pattern}>
                    {filter.pattern}
                  </div>
                </Card.Body>
              </Card>
            ))}
          </div>
        </Col>
        <Col xs={6} className="p-3 ps-0">
          <div className="border">
            <h5 className="my-3 text-center">
              <HddRack size={48} title="Stockage" color="#555" />
              &emsp;NAS
            </h5>
            <Card className="download-card" key="0-refresh">
              <Card.Body style={{ height: '4.5em' }} className="d-flex">
                {nasQuotaProgressBar}
                <ButtonGroup>
                  <Button
                    variant="dark"
                    onClick={() => ctx.apiClient.checkSeedbox()}
                    title="Télécharger nouveaux fichiers depuis la seedbox"
                  >
                    <CloudDownload size={16} title="Télécharger" />
                  </Button>
                  <Button
                    variant="dark"
                    onClick={() => this.setState({ showAllDownloads: !showAllDownloads })}
                    title={showAllDownloads ? 'Afficher seulement les nouveaux' : 'Afficher tout'}
                  >
                    {showAllDownloads ? <Eye size={16} title="Vu" /> : <EyeSlash size={16} title="Non vu" />}
                  </Button>
                </ButtonGroup>
              </Card.Body>
            </Card>
            {downloadCards}
          </div>
        </Col>
      </Row>
    );
  }
}
