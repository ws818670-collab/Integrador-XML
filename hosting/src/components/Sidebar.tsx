import { useEffect, useState } from 'react';
import type { UserProfile, Client } from '../types/auth';

interface SidebarProps {
  userEmail: string | null;
  userProfile: UserProfile | null;
  clients: Client[];
  selectedClientId: string | null;
  onClientChange: (clientId: string) => void;
  currentEnvironment?: 'sandbox' | 'production';
  credentials?: { clientId: string; environment: 'sandbox' | 'production'; hasSecret?: boolean } | null;
  onCredentialsClick: () => void;
  onLogsClick: () => void;
  onAdminClick?: () => void;
  onEnvironmentToggle?: () => void;
  onProfileEditClick?: () => void;
  onLogoutClick: () => void;
  isAdmin: boolean;
  logsCount: number;
  credentialsValidated: boolean;
}

export function Sidebar({
  userEmail,
  userProfile,
  clients,
  selectedClientId,
  onClientChange,
  currentEnvironment,
  onCredentialsClick,
  onLogsClick,
  onAdminClick,
  onEnvironmentToggle,
  onLogoutClick,
  isAdmin,
  logsCount,
  credentialsValidated,
}: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 1100px)');
    const applyResponsiveCollapse = (matches: boolean) => {
      setIsCollapsed(matches);
    };

    applyResponsiveCollapse(media.matches);

    const onChange = (event: MediaQueryListEvent) => {
      applyResponsiveCollapse(event.matches);
    };

    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return (
    <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''} ${currentEnvironment === 'production' ? 'sidebar-production' : ''}`}>
      {/* Header */}
      <div className="sidebar-header">
        <div className="sidebar-logo">
          <span className="sidebar-logo-icon">🔌</span>
          {!isCollapsed && <span className="sidebar-logo-text">Integrador</span>}
        </div>
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="sidebar-toggle"
          title={isCollapsed ? 'Expandir' : 'Colapsar'}
        >
          {isCollapsed ? '→' : '←'}
        </button>
      </div>

      {/* User Profile */}
      {!isCollapsed && (
        <div className="sidebar-section sidebar-user">
          <div className="user-avatar">
            {userEmail?.charAt(0).toUpperCase() || 'U'}
          </div>
          <div className="user-info">
            <p className="user-name">{userProfile?.name || 'Usuário'}</p>
            <p className="user-email" title={userEmail || ''}>{userEmail}</p>
            <p
              style={{
                fontSize: '11px',
                color: '#64748b',
                margin: '4px 0 0 0',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <span style={{
                padding: '2px 6px',
                borderRadius: '999px',
                backgroundColor: userProfile?.role === 'admin' ? '#fee2e2' : '#e2e8f0',
                color: userProfile?.role === 'admin' ? '#991b1b' : '#475569',
                fontWeight: 600
              }}>
                {userProfile?.role === 'admin' ? 'Admin' : 'Operador'}
              </span>
            </p>
          </div>
        </div>
      )}

      <div className="sidebar-divider"></div>

      {!isCollapsed && currentEnvironment === 'production' && (
        <div className="sidebar-production-warning" role="alert" aria-live="polite">
          ⚠ Ambiente de PRODUCAO ativo
        </div>
      )}

      {/* Client Selection */}
      {clients.length > 0 && (
        <div className={`sidebar-section sidebar-context-section ${selectedClientId ? 'has-selection' : ''}`}>
          {!isCollapsed && <h3 className="sidebar-section-title">Cliente</h3>}
          <select
            value={selectedClientId || ''}
            onChange={(e) => onClientChange(e.target.value)}
            className={`sidebar-select ${selectedClientId ? 'selected' : ''}`}
            title={!isCollapsed ? '' : 'Selecione um cliente'}
          >
            <option value="">
              {isCollapsed ? '🏢' : 'Selecione...'}
            </option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="sidebar-divider"></div>

      {/* Main Navigation Menu */}
      <nav className="sidebar-menu">
        {isCollapsed ? (
          <>
            <button
              onClick={onCredentialsClick}
              className={`sidebar-menu-item-icon ${credentialsValidated ? 'validated' : ''}`}
              title="Credenciais"
            >
              🔐
            </button>
            <button
              onClick={onLogsClick}
              className="sidebar-menu-item-icon"
              title={`Logs ${logsCount > 0 ? `(${logsCount})` : ''}`}
            >
              📋
            </button>
            {currentEnvironment && onEnvironmentToggle && (
              <button
                onClick={onEnvironmentToggle}
                className="sidebar-menu-item-icon"
                title={`Ambiente: ${currentEnvironment === 'production' ? 'Produção' : 'Sandbox'}`}
              >
                {currentEnvironment === 'production' ? '🔴' : '🟡'}
              </button>
            )}
            {isAdmin && (
              <button
                onClick={onAdminClick}
                className="sidebar-menu-item-icon"
                title="Gestão"
              >
                ⚙️
              </button>
            )}
          </>
        ) : (
          <>
            <button
              onClick={onCredentialsClick}
              className={`sidebar-menu-item ${credentialsValidated ? 'validated' : ''}`}
            >
              <span className="menu-icon">🔐</span>
              <span className="menu-text">Credenciais</span>
              {credentialsValidated && <span className="menu-badge">✓</span>}
            </button>
            <button onClick={onLogsClick} className="sidebar-menu-item">
              <span className="menu-icon">📋</span>
              <span className="menu-text">Logs</span>
              {logsCount > 0 && <span className="menu-badge">{logsCount}</span>}
            </button>
            {currentEnvironment && onEnvironmentToggle && (
              <button onClick={onEnvironmentToggle} className={`sidebar-menu-item env-toggle ${currentEnvironment === 'production' ? 'env-production' : 'env-sandbox'}`}>
                <span className="menu-icon">{currentEnvironment === 'production' ? '🔴' : '🟡'}</span>
                <span className="menu-text">Ambiente: {currentEnvironment === 'production' ? 'Produção' : 'Sandbox'}</span>
              </button>
            )}
            {isAdmin && (
              <button onClick={onAdminClick} className="sidebar-menu-item">
                <span className="menu-icon">⚙️</span>
                <span className="menu-text">Gestão</span>
              </button>
            )}
          </>
        )}
      </nav>

      <div className="sidebar-divider"></div>

      {/* Footer - Logout */}
      <div className="sidebar-footer">
        {isCollapsed ? (
          <button onClick={onLogoutClick} className="sidebar-logout-icon" title="Sair">
            🚪
          </button>
        ) : (
          <button onClick={onLogoutClick} className="sidebar-logout">
            <span className="menu-icon">🚪</span>
            <span className="menu-text">Sair</span>
          </button>
        )}
      </div>
    </aside>
  );
}
