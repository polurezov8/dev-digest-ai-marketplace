import { type Kind, isKind } from './types';

export type SortKey = 'relevance' | 'name';

export type Route =
  | { name: 'home' }
  | { name: 'search'; q: string; kinds: Kind[]; keywords: string[]; owner: string; sort: SortKey }
  | { name: 'plugin'; plugin: string }
  | { name: 'artifact'; id: string }
  | { name: 'whats-new' }
  | { name: 'getting-started' }
  | { name: 'not-found'; hash: string };

const safeDecode = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Parses a location hash such as `#/search?q=react&kind=skill` into a route. */
export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '');
  const cut = raw.indexOf('?');
  const pathPart = cut >= 0 ? raw.slice(0, cut) : raw;
  const queryPart = cut >= 0 ? raw.slice(cut + 1) : '';
  const segments = pathPart.split('/').filter(Boolean).map(safeDecode);
  const [first, second] = segments;
  if (segments.length === 0) return { name: 'home' };
  if (first === 'search' && segments.length === 1) {
    const params = new URLSearchParams(queryPart);
    return {
      name: 'search',
      q: params.get('q') ?? '',
      kinds: params.getAll('kind').filter(isKind),
      keywords: params.getAll('kw'),
      owner: params.get('owner') ?? '',
      sort: params.get('sort') === 'name' ? 'name' : 'relevance',
    };
  }
  if (first === 'plugin' && second && segments.length === 2) return { name: 'plugin', plugin: second };
  if (first === 'artifact' && second && segments.length === 2) return { name: 'artifact', id: second };
  if (first === 'whats-new' && segments.length === 1) return { name: 'whats-new' };
  if (first === 'getting-started' && segments.length === 1) return { name: 'getting-started' };
  return { name: 'not-found', hash };
}

export const pluginHref = (plugin: string): string => `#/plugin/${encodeURIComponent(plugin)}`;
export const artifactHref = (id: string): string => `#/artifact/${encodeURIComponent(id)}`;

export function searchHref(p: {
  q?: string;
  kinds?: readonly Kind[];
  keywords?: readonly string[];
  owner?: string;
  sort?: SortKey;
}): string {
  const params = new URLSearchParams();
  if (p.q) params.set('q', p.q);
  for (const k of p.kinds ?? []) params.append('kind', k);
  for (const k of p.keywords ?? []) params.append('kw', k);
  if (p.owner) params.set('owner', p.owner);
  if (p.sort && p.sort !== 'relevance') params.set('sort', p.sort);
  const qs = params.toString();
  return qs ? `#/search?${qs}` : '#/search';
}
