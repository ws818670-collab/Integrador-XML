import React from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth, useClients, useCredentials, usePreferences } from '../context';
import type { ThemePreference } from '../types/preferences';

const PAGE_TITLES: Record<string, string> = {
  '/':          'Upload XML',
  '/upload':    'Upload XML',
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
  const [showProdConfirm, setShowProdConfirm] = React.useState(false);

  const pageTitle = PAGE_TITLES[location.pathname] ?? '';
  const userName = userProfile?.name || userEmail || 'Usuário';
  const userInitial = userName[0].toUpperCase();
  const activeTenantName = clients.find(c => c.id === selectedClientId)?.name || selectedClientId || 'tenant';

  const handleEnvToggle = () => {
    const newEnv: 'sandbox' | 'production' =
      environment === 'sandbox' ? 'production' : 'sandbox';
    if (newEnv === 'production') {
      setShowProdConfirm(true);
      return;
    }
    setCredentials({ environment: newEnv });
    localStorage.setItem('selectedEnvironment', newEnv);
  };

  const handleConfirmProd = () => {
    setShowProdConfirm(false);
    setCredentials({ environment: 'production' });
    localStorage.setItem('selectedEnvironment', 'production');
  };

  const themeOptions: { value: ThemePreference; label: string; title: string }[] = [
    { value: 'dark',   label: '🌙', title: 'Tema escuro' },
    { value: 'light',  label: '☀️', title: 'Tema claro' },
    { value: 'system', label: '💻', title: 'Tema do sistema' },
  ];

  return (
    <>
    {showProdConfirm && (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="env-confirm-title"
        style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
        onKeyDown={(e) => { if (e.key === 'Escape') setShowProdConfirm(false); }}
        tabIndex={-1}
        ref={(el) => el?.focus()}
      >
        <div style={{
          backgroundColor: 'var(--color-card-background, #fff)',
          borderRadius: '8px', padding: '24px', maxWidth: '400px', width: '90%',
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
        }}>
          <h2 id="env-confirm-title" style={{ color: '#dc2626', margin: '0 0 12px', fontSize: '18px', fontWeight: 700 }}>
            Trocar para Produção
          </h2>
          <p style={{ margin: '0 0 20px', fontSize: '14px', color: 'var(--color-foreground, #111)', lineHeight: 1.5 }}>
            Você está prestes a mudar o ambiente do tenant <strong>{activeTenantName}</strong> para{' '}
            <strong style={{ color: '#dc2626' }}>Produção</strong>. Dados fiscais reais serão afetados.
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <button
              className="btn btn-secondary"
              onClick={() => setShowProdConfirm(false)}
              autoFocus
            >
              Cancelar
            </button>
            <button
              className="btn button-danger"
              onClick={handleConfirmProd}
              style={{ backgroundColor: '#dc2626', color: '#fff', border: 'none' }}
            >
              Confirmar — Produção
            </button>
          </div>
        </div>
      </div>
    )}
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
    </>
  );
}
