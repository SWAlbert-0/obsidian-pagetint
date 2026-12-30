import type { PageTintNote } from './types';

export const VIEW_TYPE_PAGETINT_HTML = 'pagetint-html-view';
export const NOTE_PREFIX = 'course-note:';
export const ENABLED_KEY = 'pagetintEnabled';

export function cloneJson<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

export function encodeVaultUrl(vaultPath: string): string {
  const clean = String(vaultPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const segs = clean.split('/').filter(Boolean).map(seg => {
    try {
      return encodeURIComponent(decodeURIComponent(seg));
    } catch {
      return encodeURIComponent(seg);
    }
  });
  return 'https://vault.local/' + (segs.join('/') || 'page.html');
}

export function decodeVaultPathFromUrl(vaultUrl: string): string | null {
  try {
    const parsed = new URL(vaultUrl);
    if (parsed.hostname !== 'vault.local') return null;
    return parsed.pathname
      .replace(/^\/+/, '')
      .split('/')
      .map(s => {
        try {
          return decodeURIComponent(s);
        } catch {
          return s;
        }
      })
      .join('/');
  } catch {
    return null;
  }
}

export function resolveRelativeVaultPath(baseFilePath: string, href: string): string {
  const baseDir = baseFilePath.includes('/') ? baseFilePath.slice(0, baseFilePath.lastIndexOf('/')) : '';
  const cleanHref = href.split('#')[0].split('?')[0];
  let decodedHref = cleanHref;
  try {
    decodedHref = decodeURIComponent(cleanHref);
  } catch {
    // Keep raw segment if percent decoding fails.
  }
  const stack = baseDir ? baseDir.split('/').filter(Boolean) : [];
  for (const part of decodedHref.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (stack.length) stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join('/');
}

export function isValidNoteRecord(value: unknown): value is PageTintNote {
  if (!value || typeof value !== 'object') return false;
  const n = value as Record<string, unknown>;
  try {
    const proto = new URL(String(n.url || '')).protocol;
    if (proto !== 'http:' && proto !== 'https:') return false;
  } catch {
    return false;
  }
  const anchor = n.anchor as Record<string, unknown> | undefined;
  return (
    typeof n.id === 'string' &&
    /^[a-zA-Z0-9-]{1,80}$/.test(n.id) &&
    typeof n.title === 'string' &&
    typeof n.note === 'string' &&
    Boolean(anchor) &&
    typeof anchor?.exact === 'string' &&
    anchor.exact.length > 0
  );
}
