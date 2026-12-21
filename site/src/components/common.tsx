import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { copyText } from '../clipboard';
import { en } from '../i18n/en';
import { renderMarkdown } from '../markdown';
import { artifactHref, pluginHref } from '../router';
import type { Catalog, Entry, Kind } from '../types';
import type { Loadable } from '../data';
import { useBody } from '../data';

// ---------- catalog and toast context ----------

export const CatalogContext = createContext<Catalog | null>(null);
export const useCatalogData = (): Catalog => {
  const value = useContext(CatalogContext);
  if (value === null) throw new Error('CatalogContext is missing');
  return value;
};

type ToastApi = { show: (message: string) => void };
export const ToastContext = createContext<ToastApi>({ show: () => undefined });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((text: string) => {
    setMessage(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), 2000);
  }, []);
  const api = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      {message !== null && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </ToastContext.Provider>
  );
}

// ---------- small pieces ----------

export function KindBadge({ kind }: { kind: Kind }) {
  return (
    <span className="badge" data-kind={kind}>
      {en.kind[kind]}
    </span>
  );
}

export function CopyButton({ text, label = en.copy.copy, className = '' }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  const toast = useContext(ToastContext);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const onClick = async () => {
    const ok = await copyText(text);
    if (!ok) {
      toast.show(en.copy.failed);
      return;
    }
    setDone(true);
    toast.show(en.copy.toast);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setDone(false), 2000);
  };
  return (
    <button type="button" className={`btn ${className}`} onClick={onClick}>
      {done ? en.copy.copied : label}
    </button>
  );
}

export function CommandBar({ command }: { command: string }) {
  return (
    <div className="cmdbar">
      <code>
        <span className="prompt">$</span> {command}
      </code>
      <CopyButton text={command} />
    </div>
  );
}

export function Markdown({ source }: { source: string }) {
  const html = useMemo(() => renderMarkdown(source), [source]);
  // The HTML is produced by marked and sanitized by DOMPurify in renderMarkdown.
  return <div className="md" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function BodyView({ path, emptyText }: { path: string; emptyText: string }) {
  const body: Loadable<string> = useBody(path);
  switch (body.status) {
    case 'loading':
      return <p className="muted">{en.state.bodyLoading}</p>;
    case 'failed':
      return <p className="error">{en.state.bodyFailed(body.reason)}</p>;
    case 'ready':
      return body.value.trim() === '' ? <p className="muted">{emptyText}</p> : <Markdown source={body.value} />;
  }
}

export const entryHref = (e: Entry): string => (e.kind === 'plugin' ? pluginHref(e.name) : artifactHref(e.id));

export function EntryCard({ entry, installText }: { entry: Entry; installText: string }) {
  return (
    <article className="card">
      <div className="card-head">
        <KindBadge kind={entry.kind} />
        <span className="muted mono">v{entry.version}</span>
      </div>
      <h3>
        <a href={entryHref(entry)}>{entry.name}</a>
      </h3>
      <p className="clamp">{entry.description}</p>
      <div className="chips">
        {entry.keywords.slice(0, 3).map((k) => (
          <span key={k} className="chip">
            #{k}
          </span>
        ))}
      </div>
      <div className="card-foot">
        <span className="muted">
          {entry.kind === 'plugin' ? entry.owner : `${entry.plugin} · ${entry.owner}`}
        </span>
        <span className="row">
          <CopyButton text={installText} label={en.card.copyInstall} />
          <a className="btn primary" href={entryHref(entry)}>
            {en.card.open}
          </a>
        </span>
      </div>
    </article>
  );
}
