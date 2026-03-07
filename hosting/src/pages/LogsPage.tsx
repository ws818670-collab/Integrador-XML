import { useNavigate } from 'react-router-dom';
import { LogsList } from '../components/LogsList';
import { LogDetail } from '../components/LogDetail';
import { useLogs, useClients } from '../context';
import { useState } from 'react';

/**
 * LogsPage: Página de histórico com layout Master-Detail
 * Deep link: /logs
 * Lado esquerdo: lista de integrações
 * Lado direito: detalhes do log selecionado
 */
export function LogsPage() {
  const navigate = useNavigate();
  const { refreshLogs } = useLogs();
  const { clients, selectedClientId } = useClients();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const selectedClientName = clients.find((client) => client.id === selectedClientId)?.name;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshLogs();
    } catch (error) {
      console.error('[LogsPage] Erro ao atualizar logs:', error);
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      width: '100%',
    }}>
      {/* Header */}
      <div style={{
        padding: '16px 20px',
        borderBottom: '1px solid #e2e8f0',
        backgroundColor: 'white',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '20px', fontWeight: '600', color: '#0f172a' }}>
            📋 Histórico de Logs
          </h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
            {selectedClientName
              ? `Exibindo apenas integrações do cliente selecionado: ${selectedClientName}`
              : 'Selecione um cliente no topo para filtrar os logs'}
          </p>
        </div>
        
        <button
          onClick={handleRefresh}
          disabled={isRefreshing}
          style={{
            padding: '10px 20px',
            backgroundColor: isRefreshing ? '#6b7280' : '#4169e1',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            fontSize: '14px',
            fontWeight: '600',
            cursor: isRefreshing ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.2s',
            opacity: isRefreshing ? 0.7 : 1,
          }}
          onMouseEnter={(e) => {
            if (!isRefreshing) {
              e.currentTarget.style.backgroundColor = '#3557c1';
            }
          }}
          onMouseLeave={(e) => {
            if (!isRefreshing) {
              e.currentTarget.style.backgroundColor = '#4169e1';
            }
          }}
        >
          <span style={{ 
            display: 'inline-block',
            animation: isRefreshing ? 'spin 1s linear infinite' : 'none',
          }}>
            🔄
          </span>
          {isRefreshing ? 'Atualizando...' : 'Atualizar'}
        </button>
      </div>

      {/* Master-Detail Layout */}
      <div style={{
        display: 'flex',
        flex: 1,
        minHeight: 0,
        overflow: 'hidden',
      }}>
        {/* Left Panel - List */}
        <div style={{
          width: '320px',
          borderRight: '1px solid #e2e8f0',
          backgroundColor: 'white',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}>
          <div style={{ flex: 1, overflow: 'auto' }}>
            <LogsList />
          </div>
        </div>

        {/* Right Panel - Detail */}
        <div style={{
          flex: 1,
          overflow: 'hidden',
        }}>
          <LogDetail />
        </div>
      </div>

      {/* CSS para animação de spin */}
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
