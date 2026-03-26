import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth, useClients, useCredentials } from '../context';
import { appEnvironment } from '../firebase-config';

/**
 * NavBar: Navegação principal entre páginas
 * Mostra links ativos e permite deep linking
 */
export function NavBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { userProfile, logout } = useAuth();
  const { clients, selectedClientId, selectClient } = useClients();
  const { environment, setCredentials } = useCredentials();

  const isActive = (path: string) => location.pathname === path;

  const handleLogout = async () => {
    logout();
    navigate('/login');
  };

  return (
    <nav style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: '#4169E1',
      color: 'white',
      padding: '16px 24px',
      borderBottom: 'none',
      gap: '24px',
    }}>
        {/* Badge QA */}
        {appEnvironment === 'qa' && (
          <div style={{
            background: '#f59e0b',
            color: '#1c1917',
            padding: '5px 12px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: '800',
            letterSpacing: '1px',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
            boxShadow: '0 0 0 2px rgba(245, 158, 11, 0.5)',
          }}>
            🧪 QA
          </div>
        )}

        {/* Logo/Home */}
        <div style={{ display: 'flex', gap: '12px', flex: 1 }}>
        <button
          onClick={() => navigate('/')}
          style={{
            background: isActive('/') ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.1)',
            color: 'white',
            border: '1px solid rgba(255, 255, 255, 0.3)',
            padding: '8px 16px',
            borderRadius: '12px',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: '600',
            transition: 'all 0.3s',
            letterSpacing: '0.5px',
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
            e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.5)';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.background = isActive('/') ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.1)';
            e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.3)';
          }}
        >
          🏠 Home
        </button>

        <button
          onClick={() => navigate('/logs')}
          style={{
            background: isActive('/logs') ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.1)',
            color: 'white',
            border: '1px solid rgba(255, 255, 255, 0.3)',
            padding: '8px 16px',
            borderRadius: '12px',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: '600',
            transition: 'all 0.3s',
            letterSpacing: '0.5px',
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
            e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.5)';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.background = isActive('/logs') ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.1)';
            e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.3)';
          }}
        >
          📋 Logs
        </button>

        <button
          onClick={() => navigate('/settings')}
          style={{
            background: isActive('/settings') ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.1)',
            color: 'white',
            border: '1px solid rgba(255, 255, 255, 0.3)',
            padding: '8px 16px',
            borderRadius: '12px',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: '600',
            transition: 'all 0.3s',
            letterSpacing: '0.5px',
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
            e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.5)';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.background = isActive('/settings') ? 'rgba(255, 255, 255, 0.25)' : 'rgba(255, 255, 255, 0.1)';
            e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.3)';
          }}
        >
          ⚙️ Configurações
        </button>
      </div>

      {/* Seletor de Cliente */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 16px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '12px', border: '1px solid rgba(255, 255, 255, 0.3)' }}>
        <label htmlFor="client-select" style={{ fontSize: '13px', color: 'white', whiteSpace: 'nowrap', fontWeight: '600' }}>
          Cliente:
        </label>
        <select
          id="client-select"
          value={selectedClientId || ''}
          onChange={(e) => selectClient(e.target.value || null)}
          style={{
            background: 'transparent',
            color: 'white',
            border: 'none',
            padding: '4px 8px',
            borderRadius: '8px',
            fontSize: '13px',
            cursor: 'pointer',
            fontWeight: '500',
            outline: 'none',
          }}
        >
          <option value="" style={{ color: '#333' }}>Selecione um cliente</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id} style={{ color: '#333' }}>
              {client.name}
            </option>
          ))}
        </select>
      </div>

      {/* Seletor de Ambiente */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 16px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '12px', border: '1px solid rgba(255, 255, 255, 0.3)' }}>
        <label htmlFor="env-select" style={{ fontSize: '13px', color: 'white', whiteSpace: 'nowrap', fontWeight: '600' }}>
          Ambiente:
        </label>
        <select
          id="env-select"
          value={environment}
          onChange={(e) => {
            const newEnv = e.target.value as 'sandbox' | 'production';
            setCredentials({ environment: newEnv });
            localStorage.setItem('selectedEnvironment', newEnv);
          }}
          style={{
            background: environment === 'production' 
              ? 'rgba(239, 68, 68, 0.6)' 
              : 'rgba(34, 197, 94, 0.6)',
            color: 'white',
            border: 'none',
            padding: '4px 12px',
            borderRadius: '8px',
            fontSize: '13px',
            cursor: 'pointer',
            fontWeight: '600',
            outline: 'none',
            transition: 'background 0.3s',
          }}
        >
          <option value="sandbox" style={{ color: '#333', backgroundColor: '#ffffff' }}>
            🔴 SBX (Sandbox)
          </option>
          <option value="production" style={{ color: '#333', backgroundColor: '#ffffff' }}>
            🔵 PRD (Produção)
          </option>
        </select>
        <span style={{
          fontSize: '11px',
          color: environment === 'production' ? '#fca5a5' : '#86efac',
          fontWeight: '700',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}>
          {environment === 'production' ? '⚠️ PRODUÇÃO' : '✓ TESTE'}
        </span>
      </div>

      {/* Usuário e Sair */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <span style={{
          fontSize: '13px',
          color: 'white',
          fontWeight: '600',
          padding: '8px 16px',
          background: 'rgba(255, 255, 255, 0.1)',
          borderRadius: '12px',
          border: '1px solid rgba(255, 255, 255, 0.2)',
          letterSpacing: '0.5px',
        }}>
          👤 {userProfile?.name || 'Usuário'}
        </span>
        <button
          onClick={handleLogout}
          style={{
            background: 'rgba(239, 68, 68, 0.9)',
            color: 'white',
            border: '1px solid rgba(239, 68, 68, 0.6)',
            padding: '8px 16px',
            borderRadius: '12px',
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: '600',
            transition: 'all 0.3s',
            letterSpacing: '0.5px',
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.background = 'rgba(239, 68, 68, 1)';
            e.currentTarget.style.boxShadow = '0 4px 12px rgba(239, 68, 68, 0.4)';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.background = 'rgba(239, 68, 68, 0.9)';
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          Sair
        </button>
      </div>
    </nav>
  );
}
