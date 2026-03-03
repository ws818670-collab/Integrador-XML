import { useExecutionDetails } from '../context';

/**
 * ExecutionDetailsDrawer: Drawer lateral reutilizável
 * Mostra detalhes completos de uma execução (correlation ID, etapas, logs, etc)
 * Acessível de qualquer tela (Main, Logs, Admin)
 */
export function ExecutionDetailsDrawer() {
  const { executionDetailsDrawerId, closeExecutionDetails, integrationLogs } = useExecutionDetails();

  const selectedLog = executionDetailsDrawerId 
    ? integrationLogs?.find(log => log.id === executionDetailsDrawerId)
    : null;

  if (!selectedLog) return null;

  return (
    <>
      {/* Overlay */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.4)',
          zIndex: 998,
          animation: 'fadeIn 0.2s ease-out',
        }}
        onClick={closeExecutionDetails}
      />

      {/* Drawer */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width: '480px',
          backgroundColor: 'white',
          boxShadow: '-4px 0 20px rgba(0, 0, 0, 0.15)',
          zIndex: 999,
          display: 'flex',
          flexDirection: 'column',
          animation: 'slideInRight 0.3s ease-out',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px',
            borderBottom: '1px solid #e5e7eb',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: selectedLog.status === 'success' ? '#f0fdf4' : selectedLog.status === 'failed' ? '#fef2f2' : '#fffbeb',
          }}
        >
          <div>
            <h2 style={{
              margin: '0 0 4px 0',
              fontSize: '18px',
              fontWeight: '600',
              color: '#0f172a',
            }}>
              Detalhes da Execução
            </h2>
            <p style={{
              margin: 0,
              fontSize: '12px',
              color: '#64748b',
            }}>
              {selectedLog.fileName}
            </p>
          </div>
          <button
            onClick={closeExecutionDetails}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '24px',
              cursor: 'pointer',
              color: '#94a3b8',
              padding: '4px',
              lineHeight: '1',
            }}
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div
          style={{
            flex: 1,
            overflow: 'auto',
            padding: '20px',
          }}
        >
          {/* Status Badge */}
          <div style={{ marginBottom: '20px' }}>
            <span
              style={{
                display: 'inline-block',
                fontSize: '12px',
                padding: '6px 12px',
                borderRadius: '6px',
                fontWeight: '500',
                backgroundColor: selectedLog.status === 'success' ? '#d1fae5' : selectedLog.status === 'failed' ? '#fee2e2' : '#fef3c7',
                color: selectedLog.status === 'success' ? '#065f46' : selectedLog.status === 'failed' ? '#991b1b' : '#92400e',
              }}
            >
              {selectedLog.status === 'success' ? '✓ Sucesso' : selectedLog.status === 'failed' ? '✗ Falha' : '⊙ Processando'}
            </span>
          </div>

          {/* Correlation ID */}
          {selectedLog.correlationId && (
            <section style={{ marginBottom: '24px' }}>
              <h3 style={{
                margin: '0 0 8px 0',
                fontSize: '13px',
                fontWeight: '600',
                color: '#0f172a',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}>
                ID de Correlação
              </h3>
              <code
                style={{
                  display: 'block',
                  padding: '12px',
                  backgroundColor: '#f3f4f6',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontFamily: 'monospace',
                  color: '#475569',
                  wordBreak: 'break-all',
                  lineHeight: '1.5',
                }}
              >
                {selectedLog.correlationId}
              </code>
            </section>
          )}

          {/* Metadata Grid */}
          <section style={{ marginBottom: '24px' }}>
            <h3 style={{
              margin: '0 0 12px 0',
              fontSize: '13px',
              fontWeight: '600',
              color: '#0f172a',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}>
              Informações
            </h3>
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '12px',
              fontSize: '13px',
            }}>
              <div style={{ backgroundColor: '#f9fafb', padding: '12px', borderRadius: '6px' }}>
                <p style={{ margin: '0 0 4px 0', fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Modelo
                </p>
                <p style={{ margin: 0, fontSize: '14px', fontWeight: '600', color: '#0f172a' }}>
                  NF-e {selectedLog.modelo}
                </p>
              </div>
              <div style={{ backgroundColor: '#f9fafb', padding: '12px', borderRadius: '6px' }}>
                <p style={{ margin: '0 0 4px 0', fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Data
                </p>
                <p style={{ margin: 0, fontSize: '14px', fontWeight: '600', color: '#0f172a' }}>
                  {new Date(selectedLog.createdAt).toLocaleString('pt-BR')}
                </p>
              </div>
            </div>
          </section>

          {/* Error Section */}
          {selectedLog.error && (
            <section style={{ marginBottom: '24px' }}>
              <h3 style={{
                margin: '0 0 8px 0',
                fontSize: '13px',
                fontWeight: '600',
                color: '#991b1b',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}>
                <span>✕ Erro</span>
              </h3>
              <pre
                style={{
                  margin: 0,
                  padding: '12px',
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontFamily: 'monospace',
                  color: '#7f1d1d',
                  overflow: 'auto',
                  maxHeight: '200px',
                  lineHeight: '1.5',
                }}
              >
                {selectedLog.error}
              </pre>
            </section>
          )}

          {/* Process Logs */}
          {selectedLog.processLogs && selectedLog.processLogs.length > 0 && (
            <section style={{ marginBottom: '24px' }}>
              <h3 style={{
                margin: '0 0 8px 0',
                fontSize: '13px',
                fontWeight: '600',
                color: '#0f172a',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}>
                Logs Técnicos ({selectedLog.processLogs.length})
              </h3>
              <div
                style={{
                  padding: '12px',
                  backgroundColor: '#f9fafb',
                  border: '1px solid #e5e7eb',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontFamily: 'monospace',
                  color: '#475569',
                  maxHeight: '250px',
                  overflow: 'auto',
                  lineHeight: '1.6',
                }}
              >
                {selectedLog.processLogs.map((log, idx) => (
                  <div key={idx} style={{
                    padding: '4px 0',
                    borderBottom: idx < selectedLog.processLogs!.length - 1 ? '1px solid #e5e7eb' : 'none',
                  }}>
                    {log}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Files */}
          {(selectedLog.jsonFileName || selectedLog.responseFileName) && (
            <section style={{ marginBottom: '24px' }}>
              <h3 style={{
                margin: '0 0 12px 0',
                fontSize: '13px',
                fontWeight: '600',
                color: '#0f172a',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
              }}>
                Arquivos Gerados
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {selectedLog.jsonFileName && (
                  <div style={{
                    padding: '10px 12px',
                    backgroundColor: '#f3f4f6',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}>
                    <span>📄</span>
                    <code style={{ fontFamily: 'monospace', fontSize: '11px' }}>
                      {selectedLog.jsonFileName}
                    </code>
                  </div>
                )}
                {selectedLog.responseFileName && (
                  <div style={{
                    padding: '10px 12px',
                    backgroundColor: '#f3f4f6',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}>
                    <span>📋</span>
                    <code style={{ fontFamily: 'monospace', fontSize: '11px' }}>
                      {selectedLog.responseFileName}
                    </code>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '16px 20px',
            borderTop: '1px solid #e5e7eb',
            display: 'flex',
            gap: '8px',
          }}
        >
          <button
            onClick={closeExecutionDetails}
            style={{
              flex: 1,
              padding: '10px 16px',
              backgroundColor: '#f3f4f6',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: '500',
              color: '#374151',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              const target = e.currentTarget;
              target.style.backgroundColor = '#e5e7eb';
            }}
            onMouseLeave={(e) => {
              const target = e.currentTarget;
              target.style.backgroundColor = '#f3f4f6';
            }}
          >
            Fechar
          </button>
        </div>
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideInRight {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
      `}</style>
    </>
  );
}
