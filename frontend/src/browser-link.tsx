import type React from 'react';

type BrowserLinkProps = {
  href: string;
  className?: string;
  children: React.ReactNode;
};

export default function BrowserLink({ href, className, children }: BrowserLinkProps): React.JSX.Element {
  if (window.electronAPI) {
    return (
      <a className={className} href={`browser://${encodeURIComponent(href)}`}>
        {children}
      </a>
    );
  }
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
