import {currentTabId} from './api';

// Native image/video requests cannot send custom headers. Only owner, review and
// private views need the tab selector. The credential stays in its HttpOnly cookie.
const asset = /^\/api\/v1\/(?:media|profile-avatars)\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}(?:\?variant=[a-z-]+)?$/i;

export function tabMediaUrl(src: string): string;
export function tabMediaUrl(src?: string): string | undefined;
export function tabMediaUrl(src?: string) {
  if (!src || !asset.test(src)) return src;
  const tab = currentTabId();
  return tab ? src + (src.includes('?') ? '&' : '?') + 'gl_tab=' + tab : src;
}
