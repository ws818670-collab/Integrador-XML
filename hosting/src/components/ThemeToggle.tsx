import React from 'react';
import { usePreferences } from '../context/useAppHooks';
import type { ThemePreference } from '../types/preferences';
import './ThemeToggle.css';

/**
 * ThemeToggle: Toggle rápido entre temas
 * Exibe ícone do tema atual e permite trocar entre light/dark/system
 */
export function ThemeToggle() {
  const { preferences, setTheme } = usePreferences();

  const handleThemeChange = (newTheme: ThemePreference) => {
    setTheme(newTheme);
  };

  const themeIcons: Record<ThemePreference, string> = {
    light: '☀️',
    dark: '🌙',
    system: '💻',
  };

  const themeLabels: Record<ThemePreference, string> = {
    light: 'Claro',
    dark: 'Escuro',
    system: 'Sistema',
  };

  return (
    <div className="theme-toggle">
      <span className="theme-toggle-label">Tema:</span>
      <div className="theme-toggle-buttons">
        {(['light', 'dark', 'system'] as ThemePreference[]).map((theme) => (
          <button
            key={theme}
            className={`theme-toggle-btn ${preferences.theme === theme ? 'active' : ''}`}
            onClick={() => handleThemeChange(theme)}
            title={`Tema ${themeLabels[theme]}`}
            aria-label={`Mudar para tema ${themeLabels[theme]}`}
          >
            <span className="theme-icon">{themeIcons[theme]}</span>
            <span className="theme-label">{themeLabels[theme]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
