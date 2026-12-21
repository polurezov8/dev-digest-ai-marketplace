import { useEffect, useState } from 'react';
import { en } from '../i18n/en';
import { searchHref } from '../router';
import { useTheme } from '../theme';

export function Header({ repoUrl, onPalette, initialQuery }: { repoUrl: string; onPalette: () => void; initialQuery: string }) {
  const [theme, toggleTheme] = useTheme();
  const [q, setQ] = useState(initialQuery);
  useEffect(() => setQ(initialQuery), [initialQuery]);

  return (
    <header className="header">
      <a className="logo" href="#/">
        <span className="logo-mark" aria-hidden="true" />
        {en.brand}
      </a>
      <input
        className="header-search"
        value={q}
        placeholder={en.header.searchPlaceholder}
        aria-label={en.header.searchPlaceholder}
        onChange={(e) => {
          setQ(e.target.value);
          window.location.hash = searchHref({ q: e.target.value });
        }}
      />
      <nav className="nav">
        <a href="#/whats-new">{en.nav.whatsNew}</a>
        <a href="#/getting-started">{en.nav.gettingStarted}</a>
        <a href={repoUrl} target="_blank" rel="noreferrer">
          {en.nav.github}
        </a>
      </nav>
      <button type="button" className="btn" onClick={onPalette}>
        {en.header.palette} <kbd>{en.palette.shortcut}</kbd>
      </button>
      <button type="button" className="btn" onClick={toggleTheme} aria-label={en.header.switchTheme}>
        {theme === 'dark' ? en.header.themeLight : en.header.themeDark}
      </button>
    </header>
  );
}
