import { useEffect } from 'react';
import type { ThemePreference } from '../types/preferences';

/**
 * Hook para aplicar tema ao documento
 * Detecta preferência do sistema quando theme='system'
 */
export function useTheme(theme: ThemePreference) {
  useEffect(() => {
    const root = document.documentElement;

    // Remove classes existentes
    root.classList.remove('light-theme', 'dark-theme');

    if (theme === 'system') {
      // Detectar preferência do sistema
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.add(prefersDark ? 'dark-theme' : 'light-theme');

      // Listener para mudanças do sistema
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = (e: MediaQueryListEvent) => {
        root.classList.remove('light-theme', 'dark-theme');
        root.classList.add(e.matches ? 'dark-theme' : 'light-theme');
      };

      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    } else {
      // Aplicar tema explícito
      root.classList.add(`${theme}-theme`);
    }
  }, [theme]);
}
