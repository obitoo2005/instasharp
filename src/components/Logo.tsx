import type { MouseEvent } from 'react';
import { APP_TAGLINE } from '../lib/constants';

/** Resolves a file in /public against the app base, so hash routes never break it. */
export function assetUrl(path: string): string {
  return new URL(path, document.baseURI).href;
}

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <img
      className="brand__mark"
      src={assetUrl('icon.svg')}
      width={size}
      height={size}
      alt=""
      draggable={false}
      aria-hidden="true"
    />
  );
}

export function Brand({
  size = 'md',
  href = '#/',
  onClick,
}: {
  size?: 'md' | 'lg' | 'sm';
  href?: string;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const px = size === 'lg' ? 46 : size === 'sm' ? 30 : 38;
  return (
    <a
      href={href}
      className={`brand${size === 'lg' ? ' brand--lg' : size === 'sm' ? ' brand--sm' : ''}`}
      onClick={onClick}
      aria-label={`InstaSharp — ${APP_TAGLINE}`}
    >
      <LogoMark size={px} />
      <span className="brand__text">
        <span className="brand__name">
          INSTA<em>SHARP</em>
        </span>
        {size !== 'sm' && <span className="brand__tag">{APP_TAGLINE}</span>}
      </span>
    </a>
  );
}
