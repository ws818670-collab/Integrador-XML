import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth, useClients, useCredentials } from '../context';
import { appEnvironment } from '../firebase-config';

type NavIconName =
  | 'panel' | 'menu' | 'dashboard' | 'upload' | 'logs'
  | 'tenants' | 'users' | 'credentials' | 'fiscal' | 'taxcode' | 'retention'
  | 'profile' | 'logout';

function NavIcon({ name }: { name: NavIconName }) {
  const paths: Record<NavIconName, string> = {
    panel:       'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2H3V5zm0 5h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9zm4 3h4v2H7v-2z',
    menu:        'M4 7h16M4 12h16M4 17h16',
    dashboard:   'M4 5h7v7H4V5zm9 0h7v4h-7V5zM4 14h4v5H4v-5zm6 0h10v5H10v-5z',
    upload:      'M12 3v12m-5-5 5-5 5 5M4 17h16',
    logs:        'M7 4h10v3H7V4zm-2 5h14v11H5V9zm3 3h8m-8 4h8',
    tenants:     'M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6',
    users:       'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm8 4a3 3 0 0 1 0 6M23 21v-2a4 4 0 0 0-3-3.87',
    credentials: 'M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4',
    fiscal:      'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9l2 2 4-4',
    taxcode:     'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 0 1 0 2.828l-7 7a2 2 0 0 1-2.828 0l-7-7A2 2 0 0 1 3 12V7a4 4 0 0 1 4-4z',
    retention:   'M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
    profile:     'M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm0 2c-4.418 0-8 2.239-8 5v1h16v-1c0-2.761-3.582-5-8-5z',
    logout:      'M14 7l5 5-5 5M19 12H9M11 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5',
  };

  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="left-nav-icon-svg">
      <path d={paths[name]} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

interface NavItemProps {
  label: string;
  icon: NavIconName;
  isActive: boolean;
  onClick: () => void;
}

function NavItem({ label, icon, isActive, onClick }: NavItemProps) {
  return (
    <button
      onClick={onClick}
      className={`left-nav-link ${isActive ? 'active' : ''}`}
      aria-current={isActive ? 'page' : undefined}
    >
      <span className="left-nav-link-icon"><NavIcon name={icon} /></span>
      <span className="left-nav-link-text">{label}</span>
    </button>
  );
}

export function NavBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { userProfile, logout } = useAuth();
  const { clients, selectedClientId, selectClient } = useClients();
  const { environment } = useCredentials();
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('left-nav-collapsed') === '1';
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('left-nav-collapsed', collapsed ? '1' : '0');
    }
  }, [collapsed]);

  const isAdmin = userProfile?.role === 'admin';

  // Detecta item ativo: suporta path simples e path?tab=valor
  const checkActive = (path: string): boolean => {
    const [pathname, search] = path.split('?');
    if (search) {
      return location.pathname === pathname && location.search === `?${search}`;
    }
    return location.pathname === pathname;
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const menuItems = [
    { path: '/dashboard', label: 'Dashboard', icon: 'dashboard' as NavIconName },
    { path: '/upload', label: 'Upload XML', icon: 'upload' as NavIconName },
    { path: '/logs', label: 'Logs', icon: 'logs' as NavIconName },
  ];

  const adminItems = [
    { path: '/admin', label: 'Tenants', icon: 'tenants' as NavIconName },
    { path: '/admin?tab=users', label: 'Usuários', icon: 'users' as NavIconName },
  ];

  const settingsItems = [
    { path: '/settings?tab=credentials', label: 'Credenciais', icon: 'credentials' as NavIconName },
    { path: '/settings?tab=fiscal-rules', label: 'Regras Fiscais', icon: 'fiscal' as NavIconName },
    { path: '/settings?tab=tax-codes', label: 'Tax Codes', icon: 'taxcode' as NavIconName },
    { path: '/settings?tab=retention', label: 'Retenção', icon: 'retention' as NavIconName },
  ];

  return (
    <nav
      className={`left-nav-rail${collapsed ? ' collapsed' : ''}${environment === 'production' ? ' production' : ''}`}
      aria-label="Navegação principal"
    >
      <div className="left-nav-header">
        <div className="left-nav-brand">
          <span className="left-nav-brand-icon"><NavIcon name="panel" /></span>
          <div>
            <h2>Painel Fiscal</h2>
            <p>Integrador XML</p>
          </div>
        </div>
        <button
          type="button"
          className="left-nav-collapse-btn"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          title={collapsed ? 'Expandir' : 'Recolher'}
        >
          <NavIcon name="menu" />
        </button>
        {appEnvironment === 'qa' && (
          <div className="left-nav-qa-badge">🧪 QA</div>
        )}
      </div>

      {/* Seção MENU — visível para todos */}
      <div className="left-nav-links">
        <div className="left-nav-section-label">MENU</div>
        {menuItems.map((item) => (
          <NavItem
            key={item.path}
            label={item.label}
            icon={item.icon}
            isActive={checkActive(item.path)}
            onClick={() => navigate(item.path)}
          />
        ))}
      </div>

      {/* Seção ADMINISTRAÇÃO — apenas admin */}
      {isAdmin && (
        <div className="left-nav-links">
          <div className="left-nav-section-label">ADMINISTRAÇÃO</div>
          {adminItems.map((item) => (
            <NavItem
              key={item.path}
              label={item.label}
              icon={item.icon}
              isActive={checkActive(item.path)}
              onClick={() => navigate(item.path)}
            />
          ))}
        </div>
      )}

      {/* Seção CONFIGURAÇÕES — apenas admin */}
      {isAdmin && (
        <div className="left-nav-links">
          <div className="left-nav-section-label">CONFIGURAÇÕES</div>
          {settingsItems.map((item) => (
            <NavItem
              key={item.path}
              label={item.label}
              icon={item.icon}
              isActive={checkActive(item.path)}
              onClick={() => navigate(item.path)}
            />
          ))}
        </div>
      )}

      {/* Client selector */}
      <div className="left-nav-controls">
        <div className="left-nav-control-group">
          <label htmlFor="client-select">Cliente</label>
          <select
            id="client-select"
            value={selectedClientId || ''}
            onChange={(e) => selectClient(e.target.value || null)}
            className="left-nav-select"
          >
            <option value="">Selecione um cliente</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="left-nav-footer">
        <span className="left-nav-user">
          👤 {userProfile?.name || 'Usuário'}
        </span>
        {isAdmin && (
          <button
            type="button"
            onClick={() => navigate('/settings?tab=profile')}
            className="left-nav-profile"
            title="Perfil do usuário"
          >
            <span className="left-nav-link-icon"><NavIcon name="profile" /></span>
            <span className="left-nav-link-text">Perfil</span>
          </button>
        )}
        <button type="button" onClick={handleLogout} className="left-nav-logout">
          <span className="left-nav-link-icon"><NavIcon name="logout" /></span>
          <span className="left-nav-link-text">Sair</span>
        </button>
      </div>
    </nav>
  );
}
