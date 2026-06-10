import { useLocation } from 'react-router-dom';
import { useAuth, useClients, useCredentials, usePreferences } from '../context';
import type { ThemePreference } from '../types/preferences';

const PAGE_TITLES: Record<string, string> = {
  '/':          'Upload XML',
  '/dashboard': 'Dashboard',
  '/logs':      'Logs',
  '/settings':  'Configurações',
  '/admin':     'Administração',
};

export function Topbar() {
  const location = useLocation();
  const { userEmail, userProfile } = useAuth();
  const { clients, selectedClientId, selectClient } = useClients();
  const { environment, setCredentials } = useCredentials();
  const { preferences, setTheme } = usePreferences();

  const pageTitle = PAGE_TITLES[location.pathname] ?? '';
  const userName = userProfile?.name || userEmail || 'Usuário';
  const userInitial = userName[0].toUpperCase();

  const handleEnvToggle = () => {
    const newEnv: 'sandbox' | 'production' =
      environment === 'sandbox' ? 'production' : 'sandbox';
    if (
      newEnv === 'production' &&
      !window.confirm('Tem certeza que deseja trocar para PRODUÇÃO?\nDados reais serão afetados.')
    ) {
      return;
    }
    setCredentials({ environment: newEnv });
    localStorage.setItem('selectedEnvironment', newEnv);
  };

  const themeOptions: { value: ThemePreference; label: string; title: string }[] = [
    { value: 'dark',   label: '🌙', title: 'Tema escuro' },
    { value: 'light',  label: '☀️', title: 'Tema claro' },
    { value: 'system', label: '💻', title: 'Tema do sistema' },
  ];

  return (
    <header className="app-topbar">
      <div className="app-topbar-start">
        {pageTitle && <span className="app-topbar-page-title">{pageTitle}</span>}
      </div>

      <div className="app-topbar-end">
        {/* Seletor de tenant (apenas quando há mais de um) */}
        {clients.length > 1 && (
          <select
            className="app-topbar-client-select"
            value={selectedClientId || ''}
            onChange={(e) => selectClient(e.target.value || null)}
            aria-label="Selecionar tenant ativo"
          >
            <option value="">Selecione um tenant</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {selectedClientId === c.id ? `✓ ${c.name}` : c.name}
              </option>
            ))}
          </select>
        )}

        {/* Badge de ambiente */}
        <button
          type="button"
          className={`app-topbar-env-badge app-topbar-env-badge--${environment}`}
          onClick={handleEnvToggle}
          aria-label={`Ambiente: ${environment === 'production' ? 'produção' : 'sandbox'}. Clique para trocar.`}
          title={`Trocar para ${environment === 'production' ? 'sandbox' : 'produção'}`}
        >
          {environment === 'production' ? 'PRODUÇÃO' : 'SANDBOX'}
        </button>

        {/* Toggle de tema compacto */}
        <div className="app-topbar-theme-toggle" role="group" aria-label="Tema da interface">
          {themeOptions.map(({ value, label, title }) => (
            <button
              key={value}
              type="button"
              className={`app-topbar-theme-btn${preferences.theme === value ? ' active' : ''}`}
              onClick={() => setTheme(value)}
              title={title}
              aria-label={title}
              aria-pressed={preferences.theme === value}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Avatar do usuário */}
        <div className="app-topbar-avatar" aria-label={`Usuário: ${userName}`}>
          <span className="app-topbar-avatar-circle" aria-hidden="true">
            {userInitial}
          </span>
          <span className="app-topbar-avatar-name">{userName}</span>
        </div>
      </div>
    </header>
  );
}
