/** Bust browser caches for non-hashed public SVGs after encoding fixes. */
export const ASSET_REV = 'utf8';

/** Append a short rev query to /assets/*.svg so stale immutable caches do not stick. */
export function mediaUrl(url: string | null | undefined): string {
  if (!url) {
    return '';
  }
  if (!url.startsWith('/assets/') || !url.includes('.svg')) {
    return url;
  }
  if (url.includes('v=')) {
    return url;
  }
  return `${url}${url.includes('?') ? '&' : '?'}v=${ASSET_REV}`;
}
