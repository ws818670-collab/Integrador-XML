import { useEffect } from 'react';
import type { ThemePreference } from '../types/preferences';

export function useTheme(theme: ThemePreference) {
  useEffect(() => {
    const root = document.documentElement;

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const apply = (prefersDark: boolean) => {
        if (prefersDark) {
          root.removeAttribute('data-theme');
        } else {
          root.setAttribute('data-theme', 'light');
        }
      };

      apply(mediaQuery.matches);

      const handleChange = (e: MediaQueryListEvent) => apply(e.matches);
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    } else if (theme === 'light') {
      root.setAttribute('data-theme', 'light');
    } else {
      root.removeAttribute('data-theme');
    }
  }, [theme]);
}
