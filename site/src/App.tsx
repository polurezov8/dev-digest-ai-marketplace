import { useEffect, useMemo, useState } from 'react';
import { CatalogContext, ToastProvider } from './components/common';
import { Header } from './components/Header';
import { Palette } from './components/Palette';
import { useCatalog } from './data';
import { en } from './i18n/en';
import { ArtifactPage, GettingStartedPage, HomePage, NotFound, PluginPage, SearchPage, WhatsNewPage } from './pages/pages';
import { parseHash, type Route } from './router';
import { createSearcher } from './search';

function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function App() {
  const catalog = useCatalog();
  const route = useRoute();
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    document.title = en.siteTitle;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const searcher = useMemo(
    () => (catalog.status === 'ready' ? createSearcher(catalog.value.index) : null),
    [catalog],
  );

  if (catalog.status === 'loading') return <p className="status">{en.state.loading}</p>;
  if (catalog.status === 'failed') return <p className="status error">{en.state.loadFailed(catalog.reason)}</p>;
  if (searcher === null) return null;

  const page = (() => {
    switch (route.name) {
      case 'home':
        return <HomePage />;
      case 'search':
        return <SearchPage route={route} searcher={searcher} />;
      case 'plugin':
        return <PluginPage name={route.plugin} />;
      case 'artifact':
        return <ArtifactPage id={route.id} />;
      case 'whats-new':
        return <WhatsNewPage />;
      case 'getting-started':
        return <GettingStartedPage />;
      case 'not-found':
        return <NotFound />;
    }
  })();

  return (
    <CatalogContext.Provider value={catalog.value}>
      <ToastProvider>
        <Header
          repoUrl={catalog.value.index.marketplace.repoUrl}
          onPalette={() => setPaletteOpen(true)}
          initialQuery={route.name === 'search' ? route.q : ''}
        />
        <main>{page}</main>
        <footer className="footer muted">{en.footer.generated}</footer>
        {paletteOpen && <Palette searcher={searcher} onClose={() => setPaletteOpen(false)} />}
      </ToastProvider>
    </CatalogContext.Provider>
  );
}
