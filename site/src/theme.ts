import { useCallback, useState } from 'react';

export type Theme = 'dark' | 'light';
const KEY = 'catalog-theme';

const current = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(current);
  const toggle = useCallback(() => {
    const next: Theme = current() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // storage can be blocked; the theme still applies for this visit
    }
    setTheme(next);
  }, []);
  return [theme, toggle];
}
