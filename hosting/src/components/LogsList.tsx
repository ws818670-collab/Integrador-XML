import { useLogs, useExecutionDetails, useAuth, useClients } from '../context';
import { SkeletonLoader } from './SkeletonLoader';

interface LogsListProps {
  isLoading?: boolean;
}

/**
 * LogsList: Lista de integrações para master-detail layout
 * Lado esquerdo - permite selecionar qual log visualizar em detalhe
 */
export function LogsList({ isLoading = false }: LogsListProps) {
  const { integrationLogs, selectedLogId, selectLog } = useLogs();
  const { openExecutionDetails } = useExecutionDetails();
  const { userProfile } = useAuth();
  const { clients } = useClients();

  // Mostrar skeleton enquanto carrega
  if (isLoading) {
    return (
      <div style={{ padding: '12px' }}>
        <SkeletonLoader type="list" count={8} />
      </div>
    );
  }

  // Mensagem se não houver clientes disponíveis
  if (!integrationLogs || integrationLogs.length === 0) {
    // Se não há clientes carregados, mostrar mensagem diferente
    if (clients.length === 0) {
      return (
        <div style={{
          padding: '20px',
          textAlign: 'center',
          color: '#999',
        }}>
          <p style={{ fontSize: '14px', fontWeight: '500', marginBottom: '8px' }}>
            ⚠️ Nenhum cliente disponível
          </p>
          <p style={{ fontSize: '12px', color: '#bbb', marginBottom: '12px' }}>
            {userProfile?.role === 'admin' 
              ? 'Nenhum tenant foi criado no Firestore. Crie dados em /tenants collection'
              : 'Você não tem acesso a nenhum cliente'}
          </p>
          <p style={{ fontSize: '11px', color: '#ddd' }}>
            {userProfile?.clientIds && userProfile.clientIds.length > 0
              ? 'Clientes do usuário: ' + userProfile.clientIds.join(', ')
              : 'Role: ' + (userProfile?.role || 'unknown')}
          </p>
        </div>
      );
    }

    return (
      <div style={{
        padding: '20px',
        textAlign: 'center',
        color: '#999',
      }}>
        <p>Nenhuma integração encontrada</p>
      </div>
    );
  }

  // Função auxiliar para formatar data
  const formatDate = (date: string | Date) => {
    const d = new Date(date);
    return d.toLocaleDateString('pt-BR', { 
      day: '2-digit', 
      month: '2-digit',
      year: '2-digit'
    });
  };

  const formatTime = (date: string | Date) => {
    const d = new Date(date);
    return d.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  // Ícone do status
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success': return '✅';
      case 'failed': return '❌';
      case 'pending': return '⏳';
      case 'processing': return '🔄';
      default: return '📋';
    }
  };

  // Cor do status
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success':
        return { bg: '#ecfdf5', border: '#d1fae5', text: '#065f46', label: 'Sucesso' };
      case 'failed':
        return { bg: '#fef2f2', border: '#fee2e2', text: '#991b1b', label: 'Falha' };
      case 'processing':
        return { bg: '#fffbeb', border: '#fef3c7', text: '#92400e', label: 'Processando' };
      default:
        return { bg: '#f3f4f6', border: '#e5e7eb', text: '#374151', label: status };
    }
  };

  return (
    <div style={{ height: '100%', overflow: 'auto', padding: '8px' }}>
      {integrationLogs.map((log) => {
        const statusColor = getStatusColor(log.status);
        const isSelected = selectedLogId === log.id;

        return (
          <div
            key={log.id}
            onClick={() => selectLog(log.id)}
            onDoubleClick={() => openExecutionDetails(log.id)}
            style={{
              padding: '14px 12px',
              marginBottom: '8px',
              borderRadius: '8px',
              border: isSelected ? '2px solid #4169e1' : `1px solid ${statusColor.border}`,
              backgroundColor: isSelected ? '#f0f6ff' : statusColor.bg,
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              boxShadow: isSelected 
                ? '0 2px 8px rgba(65, 105, 225, 0.15)' 
                : 'none',
            }}
            onMouseEnter={(e) => {
              const el = e.currentTarget as HTMLElement;
              if (!isSelected) {
                el.style.backgroundColor = '#f8faff';
                el.style.boxShadow = '0 1px 4px rgba(0,0,0,0.08)';
                el.style.borderColor = '#4169e1';
              }
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget as HTMLElement;
              if (!isSelected) {
                el.style.backgroundColor = statusColor.bg;
                el.style.boxShadow = 'none';
                el.style.borderColor = statusColor.border;
              }
            }}
          >
            {/* Cabeçalho: Status primário */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
              <span style={{
                fontSize: '12px',
                padding: '4px 8px',
                borderRadius: '4px',
                backgroundColor: statusColor.bg,
                color: statusColor.text,
                border: `1px solid ${statusColor.border}`,
                fontWeight: '500',
                whiteSpace: 'nowrap',
              }}>
                {getStatusIcon(log.status)} {statusColor.label}
              </span>
            </div>

            {/* Informações secundárias */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
              {/* Modelo */}
              <div>
                <div style={{ fontSize: '11px', color: '#71717a', fontWeight: '500', marginBottom: '2px' }}>
                  Modelo
                </div>
                <div style={{ fontSize: '13px', color: '#1e293b', fontWeight: '600' }}>
                  {log.modelo === '55' ? '🧾 NFe 55' : log.modelo === '57' ? '📦 CTe 57' : `Modelo ${log.modelo}`}
                </div>
              </div>

              {/* Data */}
              <div>
                <div style={{ fontSize: '11px', color: '#71717a', fontWeight: '500', marginBottom: '2px' }}>
                  Data/Hora
                </div>
                <div style={{ fontSize: '13px', color: '#1e293b', fontWeight: '600' }}>
                  {formatDate(log.createdAt)}
                </div>
                <div style={{ fontSize: '12px', color: '#64748b' }}>
                  {formatTime(log.createdAt)}
                </div>
              </div>
            </div>

            {/* ID de Correlação (se existir) */}
            {log.correlationId && (
              <div style={{ marginBottom: '8px' }}>
                <div style={{ fontSize: '11px', color: '#71717a', fontWeight: '500', marginBottom: '2px' }}>
                  Correlação
                </div>
                <div 
                  style={{ 
                    fontSize: '11px', 
                    color: '#4b5563',
                    fontFamily: 'monospace',
                    backgroundColor: 'rgba(0,0,0,0.02)',
                    padding: '4px 6px',
                    borderRadius: '3px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  title={log.correlationId}
                >
                  {log.correlationId.substring(0, 12)}...
                </div>
              </div>
            )}

            {/* Hint visual */}
            <div style={{
              fontSize: '10px',
              color: '#a1a1aa',
              marginTop: '6px',
              textAlign: 'center',
              borderTop: `1px solid ${statusColor.border}`,
              paddingTop: '6px',
              fontStyle: 'italic',
            }}>
              👆 Clique para ver detalhes
            </div>
          </div>
        );
      })}
    </div>
  );
}
