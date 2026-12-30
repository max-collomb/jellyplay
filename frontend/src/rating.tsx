import React from 'react';
import { buildStyles, CircularProgressbar } from 'react-circular-progressbar';
import 'react-circular-progressbar/dist/styles.css';

import BrowserLink from './browser-link';

type RatingProps = {
  value: number;
  type?: string;
  tmdbid?: number;
};

export default class Rating extends React.PureComponent<RatingProps> {
  render(): React.JSX.Element {
    const { value, tmdbid, type } = this.props;
    const backgroundColor = value > 7 ? '#00bc8c' : value > 4 ? '#f39c12' : '#e74c3c';
    let content = (
      <CircularProgressbar
        background
        value={value * 10}
        text={`${Math.round(value * 10)}`}
        backgroundPadding={6}
        styles={buildStyles({
          backgroundColor,
          textColor: '#111',
          pathColor: '#111',
          trailColor: 'rgba(0,0,0,0.2)',
          textSize: '40px',
        })}
      />
    );
    if (tmdbid && type) {
      content = <BrowserLink href={`https://www.themoviedb.org/${type}/${tmdbid}`}>{content}</BrowserLink>;
    }
    return (
      <div className="rating d-inline-block" title={`Note spectateurs ${(value * 10).toFixed(0)}%`}>
        {content}
      </div>
    );
  }
}
