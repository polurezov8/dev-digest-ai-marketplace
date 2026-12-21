import { useEffect, useState } from 'react';
import type { Catalog, Index, Release, Stats } from './types';

export type Loadable<T> = { status: 'loading' } | { status: 'ready'; value: T } | { status: 'failed'; reason: string };

const url = (path: string): string => `${import.meta.env.BASE_URL}${path}`;

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(url(path));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function loadCatalog(): Promise<Catalog> {
  const [index, releases, stats] = await Promise.all([
    fetchJson<Index>('index.json'),
    fetchJson<Release[]>('releases.json'),
    fetchJson<Stats>('stats.json'),
  ]);
  return { index, releases, stats };
}

const reasonOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));

export function useCatalog(): Loadable<Catalog> {
  const [state, setState] = useState<Loadable<Catalog>>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    loadCatalog().then(
      (value) => live && setState({ status: 'ready', value }),
      (err: unknown) => live && setState({ status: 'failed', reason: reasonOf(err) }),
    );
    return () => {
      live = false;
    };
  }, []);
  return state;
}

/** Loads a generated markdown body; an empty path resolves to an empty document. */
export function useBody(path: string): Loadable<string> {
  const [state, setState] = useState<Loadable<string>>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    if (path === '') {
      setState({ status: 'ready', value: '' });
      return undefined;
    }
    setState({ status: 'loading' });
    fetch(url(`bodies/${path}`))
      .then((res) => {
        if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
        return res.text();
      })
      .then(
        (value) => live && setState({ status: 'ready', value }),
        (err: unknown) => live && setState({ status: 'failed', reason: reasonOf(err) }),
      );
    return () => {
      live = false;
    };
  }, [path]);
  return state;
}
