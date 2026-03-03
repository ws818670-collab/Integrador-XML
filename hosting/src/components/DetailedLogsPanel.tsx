import React, { useState } from 'react';

interface BatchFileResult {
  fileName: string;
  modelo: '55' | '57';
  status: 'pending' | 'processing' | 'success' | 'failed';
  correlationId?: string;
  message?: string;
  technicalLogs?: string[];
}

interface DetailedLogsPanelProps {
  batchResults: BatchFileResult[];
  isProcessing?: boolean;
}

type LogViewMode = 'executive' | 'technical';

export function DetailedLogsPanel({ batchResults, isProcessing = false }: DetailedLogsPanelProps) {
  const [viewMode, setViewMode] = useState<LogViewMode>('executive');
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  if (batchResults.length === 0) {
    return null;
  }

  const getStatusIcon = (status: BatchFileResult['status']) => {
    switch (status) {
      case 'success':
        return '✅';
      case 'failed':
        return '❌';
      case 'processing':
        return '⏳';
      case 'pending':
        return '⏸️';
      default:
        return '❓';
    }
  };

  const getStatusLabel = (status: BatchFileResult['status']) => {
    const labels: Record<BatchFileResult['status'], string> = {
      success: 'Sucesso',
      failed: 'Falha',
      processing: 'Processando',
      pending: 'Pendente'
    };
    return labels[status];
  };

  const getStatusColor = (status: BatchFileResult['status']) => {
    switch (status) {
      case 'success':
        return { bg: '#f0fdf4', border: '#bbf7d0', text: '#166534' };
      case 'failed':
        return { bg: '#fef2f2', border: '#fecaca', text: '#991b1b' };
      case 'processing':
        return { bg: '#fffbeb', border: '#fcd34d', text: '#92400e' };
      case 'pending':
        return { bg: '#f0f9ff', border: '#bae6fd', text: '#0c4a6e' };
      default:
        return { bg: '#f1f5f9', border: '#cbd5e1', text: '#475569' };
    }
  };

  // Calcular summary
  const stats = {
    total: batchResults.length,
    success: batchResults.filter(r => r.status === 'success').length,
    failed: batchResults.filter(r => r.status === 'failed').length,
    processing: batchResults.filter(r => r.status === 'processing').length,
    pending: batchResults.filter(r => r.status === 'pending').length
  };

  return (
    <div style={{ marginBottom: '24px' }}>
      {/* Cabeçalho com título e controles */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '16px',
        gap: '16px',
        flexWrap: 'wrap'
      }}>
        <div>
          <h3 style={{ fontSize: '14px', fontWeight: '600', margin: '0' }}>
            📋 Feedback Individual por Arquivo
          </h3>
          <p style={{ fontSize: '12px', color: '#64748b', margin: '4px 0 0 0' }}>
            {stats.total} arquivo(s) • ✅ {stats.success} • ❌ {stats.failed} • ⏳ {stats.processing}
          </p>
        </div>

        {/* Toggle executivo/técnico */}
        <div style={{
          display: 'flex',
          gap: '4px',
          backgroundColor: '#f1f5f9',
          padding: '4px',
          borderRadius: '6px'
        }}>
          <button
            onClick={() => setViewMode('executive')}
            style={{
              padding: '6px 12px',
              backgroundColor: viewMode === 'executive' ? '#3b82f6' : 'transparent',
              color: viewMode === 'executive' ? 'white' : '#475569',
              border: 'none',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            👤 Executivo
          </button>
          <button
            onClick={() => setViewMode('technical')}
            style={{
              padding: '6px 12px',
              backgroundColor: viewMode === 'technical' ? '#3b82f6' : 'transparent',
              color: viewMode === 'technical' ? 'white' : '#475569',
              border: 'none',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            ⚙️ Técnico
          </button>
        </div>
      </div>

      {/* Lista de arquivos */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {batchResults.map((result, index) => {
          const colors = getStatusColor(result.status);
          const isExpanded = expandedIndex === index && viewMode === 'technical';

          return (
            <div
              key={index}
              style={{
                backgroundColor: colors.bg,
                border: `2px solid ${colors.border}`,
                borderRadius: '6px',
                overflow: 'hidden'
              }}
            >
              {/* Item header */}
              <div
                onClick={() => {
                  if (viewMode === 'technical' && result.technicalLogs?.length) {
                    setExpandedIndex(isExpanded ? null : index);
                  }
                }}
                style={{
                  padding: '12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: viewMode === 'technical' && result.technicalLogs?.length ? 'pointer' : 'default'
                }}
              >
                <div style={{ display: 'flex', alignItems: ' center', gap: '12px', flex: 1 }}>
                  <span style={{ fontSize: '18px' }}>{getStatusIcon(result.status)}</span>
                  <div>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      marginBottom: '4px'
                    }}>
                      <p style={{
                        fontSize: '13px',
                        fontWeight: '500',
                        margin: '0',
                        color: '#1a202c'
                      }}>
                        {result.fileName}
                      </p>
                      <span style={{
                        fontSize: '11px',
                        padding: '2px 8px',
                        backgroundColor: result.modelo === '55' ? '#dbeafe' : '#fef3c7',
                        color: result.modelo === '55' ? '#0c4a6e' : '#92400e',
                        borderRadius: '3px',
                        fontWeight: '600'
                      }}>
                        NF-e {result.modelo}
                      </span>
                    </div>

                    <p style={{
                      fontSize: '12px',
                      color: colors.text,
                      margin: '0',
                      fontWeight: '500'
                    }}>
                      {viewMode === 'executive'
                        ? result.status === 'success'
                          ? result.message
                          : result.status === 'failed'
                          ? `Erro: ${result.message}`
                          : result.status === 'processing'
                          ? 'Processando...'
                          : 'Aguardando processamento'
                        : getStatusLabel(result.status) + (result.technicalLogs?.length ? ` (${result.technicalLogs.length} log(s))` : '')}
                    </p>
                    {viewMode === 'technical' && result.correlationId && (
                      <p style={{ fontSize: '11px', color: '#64748b', margin: '4px 0 0 0' }}>
                        CorrelationId: {result.correlationId}
                      </p>
                    )}
                  </div>
                </div>

                {viewMode === 'technical' && result.technicalLogs?.length ? (
                  <div style={{
                    fontSize: '16px',
                    transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s'
                  }}>
                    ▼
                  </div>
                ) : null}
              </div>

              {/* Detalhes técnicos */}
              {viewMode === 'technical' && isExpanded && result.technicalLogs?.length ? (
                <div style={{
                  padding: '12px',
                  backgroundColor: 'rgba(0,0,0,0.02)',
                  borderTop: `1px solid ${colors.border}`,
                  maxHeight: '300px',
                  overflowY: 'auto',
                  fontFamily: 'monospace',
                  fontSize: '11px',
                  color: '#1a202c',
                  lineHeight: '1.5',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word'
                }}>
                  {result.technicalLogs.join('\n')}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Nota de progresso */}
      {isProcessing && (
        <div style={{
          marginTop: '12px',
          padding: '12px',
          backgroundColor: '#fef3c7',
          border: '1px solid #fcd34d',
          borderRadius: '6px',
          fontSize: '12px',
          color: '#92400e'
        }}>
          ⏳ Processamento em andamento... Os resultados serão atualizados em tempo real.
        </div>
      )}
    </div>
  );
}
