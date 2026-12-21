import MiniSearch from 'minisearch';
import { type Entry, type Index, type Kind, allEntries } from './types';

type Doc = {
  id: string;
  name: string;
  description: string;
  keywords: string;
  text: string;
};

export type SearchFilters = { kinds?: readonly Kind[]; keywords?: readonly string[]; owner?: string };

export type Searcher = {
  /** Entries matching the text query (all entries when the query is blank), best first. */
  search: (query: string) => Entry[];
  entries: Entry[];
};

const toDoc = (e: Entry): Doc => ({
  id: e.id,
  name: e.name,
  description: e.description,
  keywords: e.keywords.join(' '),
  text: e.searchText,
});

export function createSearcher(index: Index): Searcher {
  const entries = allEntries(index);
  const byId = new Map(entries.map((e) => [e.id, e] as const));
  const mini = new MiniSearch<Doc>({
    fields: ['name', 'description', 'keywords', 'text'],
    searchOptions: {
      boost: { name: 5, keywords: 3, description: 2, text: 1 },
      prefix: true,
      fuzzy: 0.2,
      combineWith: 'AND',
    },
  });
  mini.addAll(entries.map(toDoc));
  return {
    entries,
    search(query) {
      const q = query.trim();
      if (q === '') return entries;
      return mini
        .search(q)
        .map((hit) => byId.get(String(hit.id)))
        .filter((e): e is Entry => e !== undefined);
    },
  };
}

export function applyFilters(entries: readonly Entry[], f: SearchFilters): Entry[] {
  return entries.filter((e) => {
    if (f.kinds && f.kinds.length > 0 && !f.kinds.includes(e.kind)) return false;
    if (f.owner && e.owner !== f.owner) return false;
    if (f.keywords && f.keywords.length > 0 && !f.keywords.some((k) => e.keywords.includes(k))) return false;
    return true;
  });
}

export function countBy<T extends string>(entries: readonly Entry[], pick: (e: Entry) => T): Map<T, number> {
  const counts = new Map<T, number>();
  for (const e of entries) {
    const key = pick(e);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}
