import { useLogs, useExecutionDetails, useAuth, useClients } from '../context';
import { SkeletonLoader } from './SkeletonLoader';
import type { IntegrationLog } from '../services/xmlService';

interface LogsListProps {
  isLoading?: boolean;
  logs?: IntegrationLog[];
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
}

/**
 * LogsList: Lista de integrações para master-detail layout
 * Lado esquerdo - permite selecionar qual log visualizar em detalhe
 */
export function LogsList({
  isLoading = false,
  logs,
  selectedIds,
  onSelectionChange,
}: LogsListProps) {
  const { integrationLogs, selectedLogId, selectLog } = useLogs();
  const { openExecutionDetails } = useExecutionDetails();
  const { userProfile } = useAuth();
  const { clients } = useClients();
  const visibleLogs = logs ?? integrationLogs;

  const allSelected = visibleLogs.length > 0 && visibleLogs.every((l) => selectedIds?.has(l.id));
  const someSelected = !allSelected && visibleLogs.some((l) => selectedIds?.has(l.id));

  const toggleAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onSelectionChange) return;
    if (allSelected) {
      onSelectionChange(new Set());
    } else {
      onSelectionChange(new Set(visibleLogs.map((l) => l.id)));
    }
  };

  const toggleOne = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!onSelectionChange || !selectedIds) return;
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectionChange(next);
  };

  // Mostrar skeleton enquanto carrega
  if (isLoading) {
    return (
      <div style={{ padding: '12px' }}>
        <SkeletonLoader type="list" count={8} />
      </div>
    );
  }

  // Mensagem se não houver clientes disponíveis
  if (!visibleLogs || visibleLogs.length === 0) {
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

  const getDocumentName = (log: IntegrationLog) => {
    const source = log.fileName || log.jsonFileName || log.responseFileName || '';
    if (!source) return '-';
    const onlyName = source.split('/').pop() || source;
    return onlyName.length > 28 ? `${onlyName.slice(0, 28)}...` : onlyName;
  };

  return (
    <div style={{ height: '100%', overflow: 'auto', padding: '8px' }}>
      <div style={{
        display: 'grid',
        gridTemplateColumns: '30px 118px 78px 1fr 112px',
        gap: '8px',
        padding: '8px 10px',
        fontSize: '11px',
        color: '#64748b',
        fontWeight: 700,
        position: 'sticky',
        top: 0,
        zIndex: 3,
        backgroundColor: '#f8fafc',
        borderBottom: '1px solid #e2e8f0',
        marginBottom: '4px',
      }}>
        <div>
          <input
            type="checkbox"
            checked={allSelected}
            ref={(el) => { if (el) el.indeterminate = someSelected; }}
            onClick={toggleAll}
            onChange={() => {}}
            style={{ cursor: 'pointer', width: '14px', height: '14px' }}
            title="Selecionar todos"
          />
        </div>
        <div>Status</div>
        <div>Modelo</div>
        <div>Documento</div>
        <div>Data/Hora</div>
      </div>

      {visibleLogs.map((log) => {
        const statusColor = getStatusColor(log.status);
        const isSelected = selectedLogId === log.id;
        const isChecked = selectedIds?.has(log.id) ?? false;

        return (
          <div
            key={log.id}
            onClick={() => selectLog(log.id)}
            onDoubleClick={() => openExecutionDetails(log.id)}
            style={{
              display: 'grid',
              gridTemplateColumns: '30px 118px 78px 1fr 112px',
              gap: '8px',
              alignItems: 'center',
              padding: '10px',
              borderRadius: '6px',
              border: isSelected ? '1px solid #4169e1' : isChecked ? '1px solid #f87171' : '1px solid #e5e7eb',
              backgroundColor: isSelected ? '#eff6ff' : isChecked ? '#fff5f5' : '#ffffff',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              marginBottom: '6px',
            }}
            onMouseEnter={(e) => {
              if (!isSelected && !isChecked) {
                e.currentTarget.style.backgroundColor = '#f8fafc';
                e.currentTarget.style.borderColor = '#cbd5e1';
              }
            }}
            onMouseLeave={(e) => {
              if (!isSelected && !isChecked) {
                e.currentTarget.style.backgroundColor = '#ffffff';
                e.currentTarget.style.borderColor = '#e5e7eb';
              }
            }}
            title="Clique para detalhes | Duplo clique para abrir drawer"
          >
            <div onClick={(e) => toggleOne(e, log.id)}>
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => {}}
                style={{ cursor: 'pointer', width: '14px', height: '14px' }}
              />
            </div>
            <div>
              <span style={{
                fontSize: '11px',
                padding: '3px 8px',
                borderRadius: '999px',
                backgroundColor: statusColor.bg,
                color: statusColor.text,
                border: `1px solid ${statusColor.border}`,
                fontWeight: 600,
                whiteSpace: 'nowrap',
              }}>
                {getStatusIcon(log.status)} {statusColor.label}
              </span>
            </div>

            <div style={{ fontSize: '13px', color: '#0f172a', fontWeight: 600 }}>
              {log.modelo === '55' ? 'NFe 55' : log.modelo === '57' ? 'CTe 57' : `Modelo ${log.modelo}`}
            </div>

            <div style={{ minWidth: 0 }}>
              <div
                title={log.fileName || log.jsonFileName || log.responseFileName || '-'}
                style={{
                  fontSize: '12px',
                  color: '#0f172a',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {getDocumentName(log)}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                ID: {log.id.slice(0, 8)}
              </div>
            </div>

            <div style={{ fontSize: '12px', color: '#334155' }}>
              <div>{formatDate(log.createdAt)}</div>
              <div style={{ color: '#64748b' }}>{formatTime(log.createdAt)}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
