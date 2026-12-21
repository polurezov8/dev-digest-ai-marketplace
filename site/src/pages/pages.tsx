import { useMemo, useState } from 'react';
import { installCommands } from '../clipboard';
import { BodyView, CommandBar, EntryCard, KindBadge, useCatalogData } from '../components/common';
import { en } from '../i18n/en';
import { artifactHref, pluginHref, searchHref, type Route, type SortKey } from '../router';
import { applyFilters, countBy, type Searcher } from '../search';
import { KINDS, type Catalog, type ComponentEntry, type Kind } from '../types';

export const installFor = (catalog: Catalog, plugin: string): string =>
  installCommands(catalog.index.marketplace.repo, catalog.index.marketplace.name, plugin).install;

const releaseDate = (date: string): string => (date === '' ? en.whatsNew.noDate : date);

// ---------- home ----------

export function HomePage() {
  const catalog = useCatalogData();
  const { stats, releases, index } = catalog;
  const [q, setQ] = useState('');
  const counts: [Kind, number][] = [
    ['plugin', stats.plugins],
    ['skill', stats.skills],
    ['agent', stats.agents],
  ];
  if (index.plugins.length === 0) {
    return (
      <section className="page">
        <div className="empty-box">
          <h2>{en.home.empty}</h2>
          <p className="muted">{en.home.emptyHint}</p>
          <a className="btn primary" href="#/getting-started">
            {en.nav.gettingStarted}
          </a>
        </div>
      </section>
    );
  }
  return (
    <section className="page">
      <div className="hero">
        <h1>{en.home.title}</h1>
        <p className="muted">{en.home.subtitle}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            window.location.hash = searchHref({ q });
          }}
        >
          <input
            className="hero-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={en.home.searchPlaceholder}
            aria-label={en.home.searchPlaceholder}
          />
        </form>
        <div className="chips">
          {stats.topKeywords.map((k) => (
            <a key={k.keyword} className="chip" href={searchHref({ keywords: [k.keyword] })}>
              #{k.keyword}
            </a>
          ))}
        </div>
      </div>

      <h2>{en.home.stats}</h2>
      <div className="stats">
        {counts.map(([kind, n]) => (
          <a key={kind} className="stat" href={searchHref({ kinds: [kind] })}>
            <strong>{n}</strong>
            <span className="muted">{en.kind[`${kind}s`]}</span>
          </a>
        ))}
      </div>

      <h2>{en.home.latest}</h2>
      <ul className="list">
        {releases.slice(0, 4).map((r) => (
          <li key={r.tag}>
            <span className="mono">v{r.version}</span>
            <a href={pluginHref(r.plugin)}>{r.plugin}</a>
            <span className="grow clamp1">{r.summary}</span>
            <span className="muted">{releaseDate(r.date)}</span>
          </li>
        ))}
      </ul>
      <a href="#/whats-new">{en.home.allReleases}</a>

      <h2>{en.home.browse}</h2>
      <div className="chips">
        {KINDS.map((kind) => (
          <a key={kind} className="chip" data-kind={kind} href={searchHref({ kinds: [kind] })}>
            <span className="dot" data-kind={kind} /> {en.kind[`${kind}s`]}
          </a>
        ))}
      </div>
    </section>
  );
}

// ---------- search ----------

export function SearchPage({ route, searcher }: { route: Extract<Route, { name: 'search' }>; searcher: Searcher }) {
  const catalog = useCatalogData();
  const { q, kinds, keywords, owner, sort } = route;

  const textHits = useMemo(() => searcher.search(q), [searcher, q]);
  const results = useMemo(() => {
    const filtered = applyFilters(textHits, { kinds, keywords, owner });
    return sort === 'name' ? [...filtered].sort((a, b) => a.name.localeCompare(b.name)) : filtered;
  }, [textHits, kinds, keywords, owner, sort]);

  const kindCounts = useMemo(() => countBy(textHits, (e) => e.kind), [textHits]);
  const ownerCounts = useMemo(() => countBy(textHits, (e) => e.owner), [textHits]);
  const keywordCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of textHits) for (const k of e.keywords) counts.set(k, (counts.get(k) ?? 0) + 1);
    return counts;
  }, [textHits]);

  const go = (patch: Partial<{ kinds: Kind[]; keywords: string[]; owner: string; sort: SortKey }>) => {
    window.location.hash = searchHref({ q, kinds, keywords, owner, sort, ...patch });
  };
  const toggle = <T,>(list: readonly T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  const hasFilters = kinds.length > 0 || keywords.length > 0 || owner !== '';

  return (
    <section className="page search-layout">
      <aside className="facets">
        <h3>{en.search.filterKind}</h3>
        {KINDS.map((k) => (
          <label key={k} className="check">
            <input type="checkbox" checked={kinds.includes(k)} onChange={() => go({ kinds: toggle(kinds, k) })} />
            {en.kind[k]} <span className="muted">{kindCounts.get(k) ?? 0}</span>
          </label>
        ))}
        <h3>{en.search.filterKeyword}</h3>
        <div className="chips">
          {[...keywordCounts.entries()]
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .slice(0, 16)
            .map(([k, n]) => (
              <button
                key={k}
                type="button"
                className={`chip ${keywords.includes(k) ? 'on' : ''}`}
                onClick={() => go({ keywords: toggle(keywords, k) })}
              >
                #{k} {n}
              </button>
            ))}
        </div>
        <h3>{en.search.filterOwner}</h3>
        {[...ownerCounts.entries()].map(([o, n]) => (
          <label key={o} className="check">
            <input type="radio" name="owner" checked={owner === o} onChange={() => go({ owner: owner === o ? '' : o })} onClick={() => owner === o && go({ owner: '' })} />
            {o} <span className="muted">{n}</span>
          </label>
        ))}
        {hasFilters && (
          <button type="button" className="btn" onClick={() => go({ kinds: [], keywords: [], owner: '' })}>
            {en.search.reset}
          </button>
        )}
      </aside>
      <div>
        <div className="results-head">
          <div>
            <h1>{q.trim() === '' ? en.search.headingAll : en.search.heading(q.trim())}</h1>
            <span className="muted">{en.search.count(results.length)}</span>
          </div>
          <label className="muted">
            {en.search.sort}{' '}
            <select value={sort} onChange={(e) => go({ sort: e.target.value === 'name' ? 'name' : 'relevance' })}>
              <option value="relevance">{en.search.sortRelevance}</option>
              <option value="name">{en.search.sortName}</option>
            </select>
          </label>
        </div>
        {results.length === 0 ? (
          <div className="empty-box">
            <h2>{en.search.noResultsTitle}</h2>
            <p className="muted">{en.search.noResultsText}</p>
            <button type="button" className="btn" onClick={() => go({ kinds: [], keywords: [], owner: '' })}>
              {en.search.reset}
            </button>
          </div>
        ) : (
          <div className="grid">
            {results.map((e) => (
              <EntryCard key={e.id} entry={e} installText={installFor(catalog, e.plugin)} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

// ---------- plugin detail ----------

type Tab = 'readme' | 'changelog' | 'compat';

export function PluginPage({ name }: { name: string }) {
  const catalog = useCatalogData();
  const [tab, setTab] = useState<Tab>('readme');
  const plugin = catalog.index.plugins.find((p) => p.name === name);
  if (!plugin) {
    return <NotFound text={en.state.unknownPlugin(name)} />;
  }
  const { marketplace } = catalog.index;
  const cmds = installCommands(marketplace.repo, marketplace.name, plugin.name);
  const components = catalog.index.entries.filter((c) => c.plugin === plugin.name);
  const groups: { title: string; items: ComponentEntry[] }[] = [
    { title: en.plugin.groupSkills(plugin.counts.skill), items: components.filter((c) => c.kind === 'skill') },
    { title: en.plugin.groupAgents(plugin.counts.agent), items: components.filter((c) => c.kind === 'agent') },
  ];
  const tabs: { key: Tab; label: string; path: string; empty: string }[] = [
    { key: 'readme', label: en.plugin.readme, path: plugin.body, empty: en.plugin.noReadme },
    { key: 'changelog', label: en.plugin.changelog, path: plugin.changelog, empty: en.plugin.noChangelog },
    { key: 'compat', label: en.plugin.compatTab, path: plugin.compat, empty: en.plugin.noCompat },
  ];
  const activeTab = tabs.find((t) => t.key === tab) ?? tabs[0];

  return (
    <section className="page">
      <a href="#/" className="back">
        {en.plugin.back}
      </a>
      <div className="title-row">
        <KindBadge kind="plugin" />
        <h1>{plugin.name}</h1>
        <span className="badge">v{plugin.version}</span>
        <span className="badge ok">{plugin.compatibility === '' ? en.plugin.unknownCompat : plugin.compatibility}</span>
      </div>
      <p className="lead">{plugin.description}</p>
      <dl className="meta">
        <div>
          <dt>{en.plugin.owner}</dt>
          <dd>{plugin.owner}</dd>
        </div>
        <div>
          <dt>{en.plugin.license}</dt>
          <dd>{plugin.license === '' ? '-' : plugin.license}</dd>
        </div>
        <div>
          <dt>{en.plugin.updated}</dt>
          <dd>{plugin.updated === '' ? '-' : plugin.updated}</dd>
        </div>
      </dl>

      <h2>{en.plugin.install}</h2>
      <p className="muted">{en.plugin.installHint}</p>
      <CommandBar command={cmds.add} />
      <CommandBar command={cmds.install} />
      <a href={plugin.githubUrl} target="_blank" rel="noreferrer">
        {en.plugin.viewOnGithub}
      </a>

      <h2>{en.plugin.dependencies}</h2>
      {plugin.dependencies.length === 0 ? (
        <p className="muted">{en.plugin.noDependencies}</p>
      ) : (
        <div className="chips">
          {plugin.dependencies.map((d) => (
            <a key={d.name} className="chip" href={pluginHref(d.name)}>
              {d.name} <span className="muted">{en.plugin.dependencyRange(d.version)}</span>
            </a>
          ))}
        </div>
      )}

      <h2>{en.plugin.contents}</h2>
      {components.length === 0 && <p className="muted">{en.plugin.noComponents}</p>}
      {groups
        .filter((g) => g.items.length > 0)
        .map((g) => (
          <div key={g.title}>
            <h3>{g.title}</h3>
            <ul className="list">
              {g.items.map((c) => (
                <li key={c.id}>
                  <a href={artifactHref(c.id)}>{c.name}</a>
                  <span className="mono muted">{c.invocation}</span>
                  <span className="grow clamp1">{c.description}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}

      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={t.key === tab} className={t.key === tab ? 'on' : ''} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {activeTab && <BodyView key={activeTab.key} path={activeTab.path} emptyText={activeTab.empty} />}
    </section>
  );
}

// ---------- artifact detail ----------

const fmValue = (v: string | string[]): string => (Array.isArray(v) ? v.join(', ') : v);

export function ArtifactPage({ id }: { id: string }) {
  const catalog = useCatalogData();
  const entry = catalog.index.entries.find((e) => e.id === id);
  if (!entry) return <NotFound text={en.state.unknownArtifact(id)} />;
  const install = installFor(catalog, entry.plugin);
  return (
    <section className="page">
      <nav className="crumbs">
        <a href="#/">{en.artifact.breadcrumbRoot}</a> / <a href={pluginHref(entry.plugin)}>{entry.plugin}</a> / {entry.name}
      </nav>
      <div className="title-row">
        <KindBadge kind={entry.kind} />
        <h1>{entry.name}</h1>
        <code className="chip">{entry.invocation}</code>
      </div>
      <p className="lead">{entry.description}</p>
      <dl className="meta">
        <div>
          <dt>{en.artifact.tools}</dt>
          <dd>{entry.tools.length === 0 ? en.artifact.noTools : entry.tools.join(', ')}</dd>
        </div>
        {entry.kind === 'agent' && (
          <div>
            <dt>{en.artifact.access}</dt>
            <dd>{entry.access}</dd>
          </div>
        )}
        {entry.model !== '' && (
          <div>
            <dt>{en.artifact.model}</dt>
            <dd>{entry.model}</dd>
          </div>
        )}
      </dl>
      <CommandBar command={install} />
      <p className="muted">{en.artifact.installsParent(entry.plugin)}</p>
      <a href={entry.githubUrl} target="_blank" rel="noreferrer">
        {en.artifact.viewSource}
      </a>

      <h2>{en.artifact.frontmatter}</h2>
      <table className="fm">
        <tbody>
          {Object.entries(entry.frontmatter).map(([k, v]) => (
            <tr key={k}>
              <th>{k}</th>
              <td>{fmValue(v)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>{en.artifact.document}</h2>
      <BodyView path={entry.body} emptyText="" />
    </section>
  );
}

// ---------- whats new, getting started, not found ----------

export function WhatsNewPage() {
  const { releases } = useCatalogData();
  return (
    <section className="page">
      <h1>{en.whatsNew.title}</h1>
      <p className="muted">{en.whatsNew.subtitle}</p>
      {releases.length === 0 && <p className="muted">{en.whatsNew.empty}</p>}
      <ul className="list">
        {releases.map((r) => (
          <li key={r.tag}>
            <span className="mono">v{r.version}</span>
            <a href={pluginHref(r.plugin)}>{r.plugin}</a>
            <span className="grow">{r.summary}</span>
            <span className="muted mono">{r.tag}</span>
            <span className="muted">{releaseDate(r.date)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GettingStartedPage() {
  const catalog = useCatalogData();
  const { marketplace, plugins } = catalog.index;
  const sample = plugins[0]?.name ?? '<plugin>';
  const cmds = installCommands(marketplace.repo, marketplace.name, sample);
  const commands = [cmds.add, cmds.install, `claude plugin marketplace update ${marketplace.name} && claude plugin update ${sample}@${marketplace.name}`];
  return (
    <section className="page">
      <h1>{en.start.title}</h1>
      <p className="muted">{en.start.subtitle}</p>
      <ol className="steps">
        {en.start.steps.map((step, i) => (
          <li key={step.title}>
            <h3>{step.title}</h3>
            <p className="muted">{step.text}</p>
            <CommandBar command={commands[i] ?? ''} />
          </li>
        ))}
      </ol>
      <p className="note">{en.start.note}</p>
    </section>
  );
}

export function NotFound({ text = en.state.notFoundText }: { text?: string }) {
  return (
    <section className="page">
      <div className="empty-box">
        <h2>{en.state.notFoundTitle}</h2>
        <p className="muted">{text}</p>
        <a className="btn primary" href="#/">
          {en.state.backHome}
        </a>
      </div>
    </section>
  );
}
