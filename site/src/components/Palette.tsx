import { useEffect, useMemo, useRef, useState } from 'react';
import { en } from '../i18n/en';
import type { Searcher } from '../search';
import { KindBadge, entryHref } from './common';

const MAX_RESULTS = 8;

export function Palette({ searcher, onClose }: { searcher: Searcher; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searcher.search(query).slice(0, MAX_RESULTS), [searcher, query]);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => setActive(0), [query]);

  const open = (index: number) => {
    const hit = results[index];
    if (!hit) return;
    window.location.hash = entryHref(hit);
    onClose();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') open(active);
  };

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-modal="true" aria-label={en.palette.placeholder} onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
        <input
          ref={input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={en.palette.placeholder}
          aria-label={en.palette.placeholder}
        />
        <ul>
          {results.length === 0 && <li className="muted empty">{en.palette.empty}</li>}
          {results.map((r, i) => (
            <li key={r.id}>
              <button type="button" className={i === active ? 'active' : ''} onMouseEnter={() => setActive(i)} onClick={() => open(i)}>
                <KindBadge kind={r.kind} />
                <span className="grow">
                  <strong>{r.name}</strong>
                  <span className="muted clamp1">{r.description}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="palette-hint muted">{en.palette.hint}</div>
      </div>
    </div>
  );
}
