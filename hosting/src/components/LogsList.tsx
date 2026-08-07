import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLogs, useExecutionDetails, useAuth, useClients } from '../context';
import type { IntegrationLog } from '../services/xmlService';

interface LogsListProps {
  isLoading?: boolean;
  logs?: IntegrationLog[];
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  showTenantColumn?: boolean;
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; border: string }> = {
  PENDING:    { label: 'Aguardando',  color: '#92400e', bg: '#fef3c7', border: '#fcd34d' },
  pending:    { label: 'Aguardando',  color: '#92400e', bg: '#fef3c7', border: '#fcd34d' },
  PROCESSING: { label: 'Processando', color: '#1e40af', bg: '#dbeafe', border: '#93c5fd' },
  processing: { label: 'Processando', color: '#1e40af', bg: '#dbeafe', border: '#93c5fd' },
  SENT:       { label: 'Enviado',     color: '#5b21b6', bg: '#ede9fe', border: '#c4b5fd' },
  confirmed:  { label: 'Confirmado',  color: '#166534', bg: '#dcfce7', border: '#86efac' },
  success:    { label: 'Confirmado',  color: '#166534', bg: '#dcfce7', border: '#86efac' },
  CONFIRMED:  { label: 'Confirmado',  color: '#166534', bg: '#dcfce7', border: '#86efac' },
  rejected:   { label: 'Rejeitado',   color: '#9a3412', bg: '#ffedd5', border: '#fdba74' },
  FAILED:     { label: 'Falhou',      color: '#991b1b', bg: '#fee2e2', border: '#fca5a5' },
  failed:     { label: 'Falhou',      color: '#991b1b', bg: '#fee2e2', border: '#fca5a5' },
  RETRYING:   { label: 'Repetindo',   color: '#1e40af', bg: '#dbeafe', border: '#93c5fd' },
};

const SKELETON_STYLE: React.CSSProperties = {
  backgroundColor: '#e2e8f0',
  borderRadius: '4px',
  animation: 'shimmer 1.5s ease-in-out infinite',
};

export function LogsList({
  isLoading = false,
  logs,
  selectedIds,
  onSelectionChange,
  showTenantColumn = false,
}: LogsListProps) {
  const { integrationLogs, selectedLogId, selectLog } = useLogs();
  const { openExecutionDetails } = useExecutionDetails();
  const { userProfile } = useAuth();
  const { clients } = useClients();
  const navigate = useNavigate();
  const visibleLogs = logs ?? integrationLogs;
  const getTenantName = (id: string) =>
    clients.find((c) => c.id === id)?.name ?? (id ? id.slice(0, 8) : '—');

  // Highlight em tempo real ao detectar mudança de status
  const prevStatusRef = useRef<Map<string, string>>(new Map());
  const [changedIds, setChangedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const visibleIds = new Set(visibleLogs.map(l => l.id));
    for (const key of prevStatusRef.current.keys()) {
      if (!visibleIds.has(key)) prevStatusRef.current.delete(key);
    }
    const changed = new Set<string>();
    visibleLogs.forEach(log => {
      const prev = prevStatusRef.current.get(log.id);
      if (prev !== undefined && prev !== log.status) {
        changed.add(log.id);
      }
      prevStatusRef.current.set(log.id, log.status);
    });
    if (changed.size > 0) {
      setChangedIds(changed);
      const timer = setTimeout(() => setChangedIds(new Set()), 200);
      return () => clearTimeout(timer);
    }
  }, [visibleLogs]);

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

  const extractNoteKey = (log: IntegrationLog): string => {
    if (log.chaveAcesso) return log.chaveAcesso;
    const raw = [log.correlationId, log.fileName, log.jsonFileName, log.responseFileName]
      .filter(Boolean).join(' ');
    return raw.match(/\b\d{44}\b/)?.[0] || '';
  };

  const getDocumentName = (log: IntegrationLog) => {
    const source = log.fileName || log.jsonFileName || log.responseFileName || '';
    if (!source) return '-';
    const onlyName = source.split('/').pop() || source;
    return onlyName.length > 28 ? `${onlyName.slice(0, 28)}...` : onlyName;
  };

  const formatDate = (date: string | Date) => {
    const d = new Date(date);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
  };

  const formatTime = (date: string | Date) => {
    const d = new Date(date);
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const gridCols = showTenantColumn
    ? '30px 110px 70px 70px 1fr 108px'
    : '30px 110px 70px 1fr 108px';

  if (isLoading) {
    return (
      <div style={{ padding: '12px' }}>
        <style>{`
          @keyframes shimmer { 0%,100%{opacity:1} 50%{opacity:0.4} }
          @keyframes row-highlight { 0%{background-color:#fef9c3} 100%{background-color:transparent} }
          .log-row-highlight { animation: row-highlight 200ms ease-out; }
        `}</style>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: gridCols, gap: '8px', alignItems: 'center', padding: '10px', border: '1px solid #e5e7eb', borderRadius: '6px', marginBottom: '6px' }}>
            <div style={{ ...SKELETON_STYLE, width: '14px', height: '14px' }} />
            <div style={{ ...SKELETON_STYLE, width: '80px', height: '20px', borderRadius: '999px' }} />
            <div style={{ ...SKELETON_STYLE, width: '50px', height: '16px' }} />
            {showTenantColumn && <div style={{ ...SKELETON_STYLE, width: '60px', height: '14px' }} />}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ ...SKELETON_STYLE, width: '120px', height: '14px' }} />
              <div style={{ ...SKELETON_STYLE, width: '60px', height: '12px' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ ...SKELETON_STYLE, width: '70px', height: '12px' }} />
              <div style={{ ...SKELETON_STYLE, width: '55px', height: '12px' }} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!visibleLogs || visibleLogs.length === 0) {
    if (clients.length === 0) {
      return (
        <div style={{ padding: '20px', textAlign: 'center', color: '#999' }}>
          <p style={{ fontSize: '14px', fontWeight: '500', marginBottom: '8px' }}>
            ⚠️ Nenhum cliente disponível
          </p>
          <p style={{ fontSize: '12px', color: '#bbb', marginBottom: '12px' }}>
            {userProfile?.role === 'admin'
              ? 'Nenhum tenant foi criado no Firestore.'
              : 'Você não tem acesso a nenhum cliente'}
          </p>
        </div>
      );
    }

    return (
      <div style={{ padding: '32px 20px', textAlign: 'center', color: '#94a3b8' }}>
        <div style={{ fontSize: '40px', marginBottom: '12px' }}>📭</div>
        <p style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 600, color: '#475569' }}>
          Nenhuma integração encontrada
        </p>
        <p style={{ margin: '0 0 16px 0', fontSize: '12px' }}>
          Nenhum arquivo foi processado para este filtro.
        </p>
        <button
          type="button"
          onClick={() => navigate('/upload')}
          style={{
            padding: '8px 16px',
            backgroundColor: '#3f48cc',
            color: '#fff',
            border: 'none',
            borderRadius: '6px',
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Fazer primeiro upload
        </button>
      </div>
    );
  }

  return (
    <div style={{ height: '100%', overflow: 'auto', padding: '8px' }}>
      <style>{`
        @keyframes shimmer { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes row-highlight { 0%{background-color:#fef9c3} 100%{background-color:transparent} }
        .log-row-highlight { animation: row-highlight 200ms ease-out; }
      `}</style>
      <div style={{
        display: 'grid',
        gridTemplateColumns: gridCols,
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
        {showTenantColumn && <div>Tenant</div>}
        <div>Documento</div>
        <div>Data/Hora</div>
      </div>

      {visibleLogs.map((log) => {
        const cfg = STATUS_CONFIG[log.status] ?? { label: log.status, color: '#374151', bg: '#f3f4f6', border: '#e5e7eb' };
        const isSelected = selectedLogId === log.id;
        const isChecked = selectedIds?.has(log.id) ?? false;
        const isHighlighted = changedIds.has(log.id);

        return (
          <div
            key={log.id}
            className={isHighlighted ? 'log-row-highlight' : undefined}
            onClick={() => selectLog(log.id)}
            onDoubleClick={() => openExecutionDetails(log.id)}
            style={{
              display: 'grid',
              gridTemplateColumns: gridCols,
              gap: '8px',
              alignItems: 'center',
              padding: '10px',
              borderRadius: '6px',
              border: isSelected ? '1px solid #3f48cc' : isChecked ? '1px solid #f87171' : '1px solid #e5e7eb',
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
              <span
                aria-label={`Status: ${log.status}`}
                style={{
                  fontSize: '11px',
                  padding: '3px 8px',
                  borderRadius: '999px',
                  backgroundColor: cfg.bg,
                  color: cfg.color,
                  border: `1px solid ${cfg.border}`,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  display: 'inline-block',
                }}
              >
                {cfg.label}
              </span>
            </div>

            <div style={{ fontSize: '13px', color: '#0f172a', fontWeight: 600 }}>
              {log.modelo === '55' ? 'NF-e 55' : log.modelo === '57' ? 'CT-e 57' : `Mod. ${log.modelo}`}
            </div>

            {showTenantColumn && (
              <div style={{ fontSize: '11px', color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                title={log.tenantId ?? ''}>
                {getTenantName(log.tenantId ?? '')}
              </div>
            )}

            <div style={{ minWidth: 0 }}>
              {/* Número + série da nota */}
              <div style={{ display: 'flex', gap: '6px', alignItems: 'baseline', flexWrap: 'wrap' }}>
                {log.numero ? (
                  <span style={{ fontSize: '12px', color: '#0f172a', fontWeight: 700 }}>
                    Nº {log.numero}{log.serie ? `/${log.serie}` : ''}
                  </span>
                ) : (
                  <span
                    title={log.fileName || log.jsonFileName || '-'}
                    style={{ fontSize: '12px', color: '#0f172a', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '180px', display: 'inline-block' }}
                  >
                    {getDocumentName(log)}
                  </span>
                )}
              </div>
              {/* Chave de acesso truncada */}
              {(log.chaveAcesso || extractNoteKey(log)) && (
                <div
                  title={log.chaveAcesso || extractNoteKey(log)}
                  style={{ fontSize: '10px', color: '#64748b', fontFamily: 'monospace', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {(log.chaveAcesso || extractNoteKey(log)).slice(0, 22)}…
                </div>
              )}
              {/* Ticket Avalara */}
              {log.integrationId && (
                <div style={{ fontSize: '10px', color: '#6366f1', fontFamily: 'monospace', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                  title={`Ticket Avalara: ${log.integrationId}`}>
                  🎫 {log.integrationId.slice(0, 16)}…
                </div>
              )}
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
