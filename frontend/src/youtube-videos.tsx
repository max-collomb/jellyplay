import React from 'react';

import Spinner from 'react-bootstrap/Spinner';

import BrowserLink from './browser-link';
import { ctx } from './common';

type YoutubeVideosProps = {
  search: string;
};
type YoutubeVideosState = {
  videos: { title: string; date: string; url: string; thumbnail: string }[];
  loading: boolean;
};

export default class YoutubeVideos extends React.Component<YoutubeVideosProps, YoutubeVideosState> {
  constructor(props: YoutubeVideosProps) {
    super(props);
    this.state = {
      videos: [],
      loading: false,
    };
  }

  componentDidMount() {
    this.search();
  }

  componentDidUpdate(prevProps: YoutubeVideosProps) {
    const { search } = this.props;
    if (prevProps.search !== search && search !== '') {
      this.search();
    }
  }

  async search() {
    const { search } = this.props;
    if (search?.length) {
      this.setState({ videos: [], loading: true });
      const response = await ctx.youtubeClient.search(search);
      const videos = response.items.map((item) => ({
        title: item.snippet.title,
        date: new Date(item.snippet.publishedAt).toLocaleDateString(),
        url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
        thumbnail: item.snippet.thumbnails.medium.url,
      }));
      this.setState({
        loading: false,
        videos,
      });
    }
  }

  normalizeString(str: string): string {
    return str.replace(/&#([0-9]+);/g, (_match, code) => String.fromCharCode(code));
  }

  render(): React.JSX.Element {
    const { videos, loading } = this.state;
    return (
      <div>
        <div className="d-flex flex-wrap mt-3">
          {videos.map((video) => (
            <BrowserLink
              key={video.url}
              className="media-card landscape text-reset text-decoration-none"
              href={video.url}
            >
              <span className="poster" style={{ backgroundImage: `url(${video.thumbnail})` }}>
                <b>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="currentColor"
                    className="bi bi-play-circle-fill"
                    viewBox="0 0 16 16"
                  >
                    <title>Lire</title>
                    <path d="m11.596 8.697-6.363 3.692c-.54.313-1.233-.066-1.233-.697V4.308c0-.63.692-1.01 1.233-.696l6.363 3.692a.802.802 0 0 1 0 1.393z" />
                  </svg>
                </b>
              </span>
              <span className="title" title={this.normalizeString(video.title)}>
                {this.normalizeString(video.title)}
              </span>
              <span className="infos d-flex justify-content-between">
                <span className="year">{video.date}</span>
              </span>
            </BrowserLink>
          ))}
        </div>
        {loading ? (
          <div className="text-center">
            <Spinner animation="border" variant="light" />
          </div>
        ) : null}
      </div>
    );
  }
}
