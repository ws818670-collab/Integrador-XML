import { useLogs } from '../context';
import { useEffect, useState } from 'react';

type DetailTab = 'info' | 'json' | 'logs' | 'arquivos';

/**
 * LogDetail: Exibe detalhes do log selecionado
 * Lado direito - mostra correlation ID, mensagens de erro, logs técnicos, JSON, etc
 */
export function LogDetail() {
  const { integrationLogs, selectedLogId } = useLogs();
  const [activeTab, setActiveTab] = useState<DetailTab>('info');
  const [copyJsonStatus, setCopyJsonStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const selectedLog = integrationLogs?.find(log => log.id === selectedLogId);

  useEffect(() => {
    setCopyJsonStatus('idle');
  }, [selectedLogId, activeTab]);

  const handleCopyJson = async () => {
    if (!selectedLog?.jsonData) return;

    const jsonText = JSON.stringify(selectedLog.jsonData, null, 2);

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(jsonText);
      } else {
        // Fallback para contextos sem Clipboard API
        const textArea = document.createElement('textarea');
        textArea.value = jsonText;
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textArea);

        if (!ok) {
          throw new Error('copy-failed');
        }
      }

      setCopyJsonStatus('success');
    } catch (error) {
      console.error('[LogDetail] Erro ao copiar JSON:', error);
      setCopyJsonStatus('error');
    }

    setTimeout(() => setCopyJsonStatus('idle'), 2000);
  };

  if (!selectedLogId || !selectedLog) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        color: '#999',
        backgroundColor: '#f9fafb',
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '48px', marginBottom: '12px' }}>👈</div>
          <p>Selecione um log para visualizar os detalhes</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      height: '100%',
      overflow: 'hidden',
      backgroundColor: '#f9fafb',
      display: 'flex',
      flexDirection: 'column',
    }}>
      {/* Header sticky com abas */}
      <div style={{
        backgroundColor: 'white',
        padding: '16px 20px',
        borderBottom: '1px solid #e2e8f0',
        position: 'sticky',
        top: 0,
        zIndex: 10,
        boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
      }}>
        {/* Título e Status */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>
            {selectedLog.modelo === '55' ? '🧾 NFe 55' : selectedLog.modelo === '57' ? '📦 CTe 57' : '📄'} - Detalhes
          </h3>
          <span style={{
            fontSize: '12px',
            padding: '4px 8px',
            borderRadius: '4px',
            backgroundColor: selectedLog.status === 'success' ? '#d1fae5' : selectedLog.status === 'failed' ? '#fee2e2' : '#fef3c7',
            color: selectedLog.status === 'success' ? '#065f46' : selectedLog.status === 'failed' ? '#991b1b' : '#92400e',
            fontWeight: '500',
          }}>
            {selectedLog.status.toUpperCase()}
          </span>
        </div>

        {/* Modelo e Data */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '13px', color: '#64748b', marginBottom: '12px' }}>
          <div>
            <span style={{ fontWeight: '500', color: '#475569' }}>Modelo:</span> {selectedLog.modelo}
          </div>
          <div>
            <span style={{ fontWeight: '500', color: '#475569' }}>Data:</span> {new Date(selectedLog.createdAt).toLocaleString()}
          </div>
        </div>

        {/* Abas de navegação */}
        <div style={{ display: 'flex', gap: '4px', borderTop: '1px solid #e5e7eb', paddingTop: '12px' }}>
          {[
            { id: 'info' as DetailTab, label: '📋 Info' },
            { id: 'json' as DetailTab, label: '📄 JSON' },
            { id: 'logs' as DetailTab, label: '📊 Logs' },
            { id: 'arquivos' as DetailTab, label: '📁 Arquivos' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '6px 12px',
                fontSize: '12px',
                fontWeight: activeTab === tab.id ? '600' : '500',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                backgroundColor: activeTab === tab.id ? '#4169e1' : 'transparent',
                color: activeTab === tab.id ? 'white' : '#64748b',
                borderBottom: activeTab === tab.id ? '2px solid #4169e1' : '2px solid transparent',
                transition: 'all 0.2s',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Conteúdo dinâmico por aba */}
      <div style={{
        flex: 1,
        overflow: 'auto',
        padding: '16px',
      }}>
        {activeTab === 'info' && (
          <>
            {/* Correlation ID */}
            {selectedLog.correlationId && (
              <div style={{
                backgroundColor: 'white',
                padding: '16px',
                borderRadius: '8px',
                marginBottom: '16px',
              }}>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '600', color: '#0f172a' }}>
                  ID de Correlação
                </h4>
                <code style={{
                  padding: '8px',
                  backgroundColor: '#f3f4f6',
                  borderRadius: '4px',
                  display: 'block',
                  fontSize: '12px',
                  wordBreak: 'break-all',
                  fontFamily: 'monospace',
                }}>
                  {selectedLog.correlationId}
                </code>
              </div>
            )}

            {/* Error Message */}
            {selectedLog.error && (
              <div style={{
                backgroundColor: 'white',
                padding: '16px',
                borderRadius: '8px',
                marginBottom: '16px',
                borderLeft: '3px solid #ef4444',
              }}>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '600', color: '#991b1b' }}>
                  Erro
                </h4>
                <pre style={{
                  margin: 0,
                  padding: '8px',
                  backgroundColor: '#fef2f2',
                  borderRadius: '4px',
                  fontSize: '12px',
                  overflow: 'auto',
                  color: '#7f1d1d',
                  fontFamily: 'monospace',
                  lineHeight: '1.4',
                  maxHeight: '200px',
                }}>
                  {selectedLog.error}
                </pre>
              </div>
            )}
          </>
        )}

        {activeTab === 'json' && (
          <div style={{
            backgroundColor: 'white',
            padding: '16px',
            borderRadius: '8px',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h4 style={{ margin: 0, fontSize: '13px', fontWeight: '600', color: '#0f172a' }}>
                JSON Processado
              </h4>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {copyJsonStatus === 'success' && (
                  <span style={{ fontSize: '12px', color: '#16a34a', fontWeight: 600 }}>Copiado!</span>
                )}
                {copyJsonStatus === 'error' && (
                  <span style={{ fontSize: '12px', color: '#dc2626', fontWeight: 600 }}>Erro ao copiar</span>
                )}

                <button
                  type="button"
                  onClick={handleCopyJson}
                  disabled={!selectedLog.jsonData}
                  style={{
                    border: '1px solid #dbe3f0',
                    backgroundColor: selectedLog.jsonData ? '#f8fbff' : '#f3f4f6',
                    color: selectedLog.jsonData ? '#1d4ed8' : '#9ca3af',
                    borderRadius: '6px',
                    padding: '6px 10px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: selectedLog.jsonData ? 'pointer' : 'not-allowed',
                  }}
                >
                  📋 Copiar JSON
                </button>
              </div>
            </div>

            {selectedLog.jsonData ? (
              <pre style={{
                margin: 0,
                padding: '12px',
                backgroundColor: '#f9fafb',
                borderRadius: '4px',
                fontSize: '11px',
                overflow: 'auto',
                color: '#374151',
                fontFamily: '"Courier New", monospace',
                lineHeight: '1.5',
                maxHeight: '100%',
                border: '1px solid #e5e7eb',
                wordBreak: 'break-word',
                whiteSpace: 'pre-wrap',
              }}>
                {JSON.stringify(selectedLog.jsonData, null, 2)}
              </pre>
            ) : (
              <div style={{ color: '#999', fontSize: '12px', padding: '20px', textAlign: 'center', backgroundColor: '#f9fafb', borderRadius: '4px' }}>
                ❌ Nenhum JSON processado para este log
              </div>
            )}
          </div>
        )}

        {activeTab === 'logs' && (
          <div style={{
            backgroundColor: 'white',
            padding: '16px',
            borderRadius: '8px',
          }}>
            <h4 style={{ margin: '0 0 12px 0', fontSize: '13px', fontWeight: '600', color: '#0f172a' }}>
              Logs de Processamento ({selectedLog.processLogs?.length || 0})
            </h4>
            {selectedLog.processLogs && selectedLog.processLogs.length > 0 ? (
              <div style={{
                maxHeight: '100%',
                overflow: 'auto',
                backgroundColor: '#f9fafb',
                borderRadius: '4px',
                padding: '8px',
                border: '1px solid #e5e7eb',
              }}>
                {selectedLog.processLogs.map((logEntry: string, idx: number) => (
                  <div key={idx} style={{
                    fontSize: '12px',
                    color: '#475569',
                    fontFamily: 'monospace',
                    padding: '4px 0',
                    borderBottom: idx < selectedLog.processLogs!.length - 1 ? '1px solid #e5e7eb' : 'none',
                  }}>
                    {logEntry}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: '#999', fontSize: '12px', padding: '20px', textAlign: 'center' }}>
                ❌ Nenhum log disponível
              </div>
            )}
          </div>
        )}

        {activeTab === 'arquivos' && (
          <div style={{
            backgroundColor: 'white',
            padding: '16px',
            borderRadius: '8px',
          }}>
            <h4 style={{ margin: '0 0 12px 0', fontSize: '13px', fontWeight: '600', color: '#0f172a' }}>
              Arquivos Gerados
            </h4>
            <div style={{ fontSize: '12px', color: '#475569', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {selectedLog.jsonFileName ? (
                <div style={{ padding: '8px', backgroundColor: '#f3f4f6', borderRadius: '4px', wordBreak: 'break-all' }}>
                  📄 JSON: <code>{selectedLog.jsonFileName}</code>
                </div>
              ) : (
                <div style={{ color: '#999', padding: '8px' }}>Sem arquivo JSON</div>
              )}
              {selectedLog.responseFileName ? (
                <div style={{ padding: '8px', backgroundColor: '#f3f4f6', borderRadius: '4px', wordBreak: 'break-all' }}>
                  📋 Response: <code>{selectedLog.responseFileName}</code>
                </div>
              ) : (
                <div style={{ color: '#999', padding: '8px' }}>Sem response</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
