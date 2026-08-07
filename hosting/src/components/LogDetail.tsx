import { useLogs, useClients, useUI } from '../context';
import { useEffect, useState } from 'react';
import { getStorageFileContent, reprocessLog } from '../services/xmlService';

type DetailTab = 'info' | 'json' | 'logs' | 'arquivos';

/**
 * LogDetail: Exibe detalhes do log selecionado
 * Lado direito - mostra correlation ID, mensagens de erro, logs técnicos, JSON, etc
 */
const REPROCESSABLE = new Set(['FAILED', 'failed', 'REJECTED', 'rejected']);

export function LogDetail() {
  const { integrationLogs, selectedLogId } = useLogs();
  const { selectedClientId } = useClients();
  const { showToast } = useUI();
  const [activeTab, setActiveTab] = useState<DetailTab>('info');
  const [isReprocessing, setIsReprocessing] = useState(false);
  const [copyJsonStatus, setCopyJsonStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [downloadJsonStatus, setDownloadJsonStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [jsonFromStorage, setJsonFromStorage] = useState<string | null>(null);
  const [responseContent, setResponseContent] = useState<string | null>(null);
  const [loadingJsonFromStorage, setLoadingJsonFromStorage] = useState(false);
  const [loadingResponse, setLoadingResponse] = useState(false);
  const [jsonStorageError, setJsonStorageError] = useState<string | null>(null);
  const [responseError, setResponseError] = useState<string | null>(null);

  const selectedLog = integrationLogs?.find(log => log.id === selectedLogId);

  const shouldHideLogLine = (line: string) => {
    const text = (line || '').trim();

    const hiddenStarts = [
      '🧩 CorrelationId:',
      '✅ XML lido do Storage',
      '📋 XML (primeiros 300 chars):',
      '✅ Validação rápida (size/format): OK',
      '🔐 Hash de idempotência:',
      '🔄 CONVERTENDO XML → JSON',
      '📊 TAMANHO DO JSON:',
      '📝 JSON completo disponível no Storage',
      '💾 JSON COMPLETO SALVO EM:',
      '📥 ACESSE O ARQUIVO NO EMULATOR EM:',
      '🚀 CHAMA A API AVALARA...',
      '📄 MÉTODO HTTP: POST',
      '📨 HEADERS: Content-Type: application/json, Authorization: Bearer ***',
      '✅ RESPONSE RECEBIDO',
      '💾 Response salvo com sucesso em:',
    ];

    return hiddenStarts.some((prefix) => text.startsWith(prefix));
  };

  const visibleProcessLogs = (selectedLog?.processLogs || []).filter((line) => !shouldHideLogLine(line));

  useEffect(() => {
    setCopyJsonStatus('idle');
    setDownloadJsonStatus('idle');
  }, [selectedLogId, activeTab]);

  useEffect(() => {
    const loadStoragePayloads = async () => {
      setJsonFromStorage(null);
      setResponseContent(null);
      setJsonStorageError(null);
      setResponseError(null);

      if (!selectedLog) return;

      const jsonPath = selectedLog.jsonFileName || (selectedLog as any).jsonStoragePath;
      if (!selectedLog.jsonData && jsonPath) {
        setLoadingJsonFromStorage(true);
        try {
          const content = await getStorageFileContent(jsonPath);
          setJsonFromStorage(content);
        } catch (error) {
          console.error('[LogDetail] Erro ao carregar JSON do Storage:', error);
          setJsonStorageError('Nao foi possivel carregar o JSON processado do Storage.');
        } finally {
          setLoadingJsonFromStorage(false);
        }
      }

      if (selectedLog.responseFileName) {
        setLoadingResponse(true);
        try {
          const response = await getStorageFileContent(selectedLog.responseFileName);
          setResponseContent(response);
        } catch (error) {
          console.error('[LogDetail] Erro ao carregar resposta da API:', error);
          setResponseError('Nao foi possivel carregar a resposta da API do Storage.');
        } finally {
          setLoadingResponse(false);
        }
      }
    };

    loadStoragePayloads();
  }, [selectedLog?.id, selectedLog?.jsonFileName, selectedLog?.responseFileName]);

  const prettyJsonText = (value: unknown) => {
    if (value === null || value === undefined) {
      return 'Sem conteudo';
    }

    if (typeof value === 'string') {
      try {
        return JSON.stringify(JSON.parse(value), null, 2);
      } catch {
        return value;
      }
    }

    return JSON.stringify(value, null, 2);
  };

  const resolvedJsonForView = selectedLog?.jsonData
    ? prettyJsonText(selectedLog.jsonData)
    : jsonFromStorage
      ? prettyJsonText(jsonFromStorage)
      : null;

  const handleCopyJson = async () => {
    if (!resolvedJsonForView) return;

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(resolvedJsonForView);
      } else {
        // Fallback para contextos sem Clipboard API
        const textArea = document.createElement('textarea');
        textArea.value = resolvedJsonForView;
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

  const handleDownloadJson = () => {
    if (!selectedLog || !resolvedJsonForView) return;

    try {
      const blob = new Blob([resolvedJsonForView], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);

      const fileName = selectedLog.jsonFileName
        ? selectedLog.jsonFileName.split('/').pop() || `${selectedLog.id}.json`
        : `log-${selectedLog.id}.json`;

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName.endsWith('.json') ? fileName : `${fileName}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);

      URL.revokeObjectURL(url);
      setDownloadJsonStatus('success');
    } catch (error) {
      console.error('[LogDetail] Erro ao baixar JSON:', error);
      setDownloadJsonStatus('error');
    }

    setTimeout(() => setDownloadJsonStatus('idle'), 2000);
  };

  const handleReprocess = async () => {
    if (!selectedLog || !selectedClientId || isReprocessing) return;
    setIsReprocessing(true);
    try {
      await reprocessLog(selectedClientId, selectedLog.id);
      showToast('Reprocessamento iniciado', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Erro ao reprocessar', 'error');
    } finally {
      setIsReprocessing(false);
    }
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
        {/* Título, Status e botão Reprocessar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>
            {selectedLog.modelo === '55' ? '🧾 NF-e 55' : selectedLog.modelo === '57' ? '📦 CT-e 57' : '📄'} - Detalhes
          </h3>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span
              aria-label={`Status: ${selectedLog.status}`}
              style={{
                fontSize: '12px',
                padding: '4px 10px',
                borderRadius: '999px',
                backgroundColor: selectedLog.status === 'confirmed' || selectedLog.status === 'success' || selectedLog.status === 'CONFIRMED' ? '#dcfce7'
                  : selectedLog.status === 'FAILED' || selectedLog.status === 'failed' || selectedLog.status === 'rejected' || selectedLog.status === 'REJECTED' ? '#fee2e2'
                  : selectedLog.status === 'SENT' || selectedLog.status === 'sent' ? '#ede9fe'
                  : '#fef3c7',
                color: selectedLog.status === 'confirmed' || selectedLog.status === 'success' || selectedLog.status === 'CONFIRMED' ? '#166534'
                  : selectedLog.status === 'FAILED' || selectedLog.status === 'failed' || selectedLog.status === 'rejected' || selectedLog.status === 'REJECTED' ? '#991b1b'
                  : selectedLog.status === 'SENT' || selectedLog.status === 'sent' ? '#5b21b6'
                  : '#92400e',
                fontWeight: 600,
              }}
            >
              {selectedLog.status.toUpperCase()}
            </span>
            {REPROCESSABLE.has(selectedLog.status) && (
              <button
                type="button"
                onClick={handleReprocess}
                disabled={isReprocessing}
                style={{
                  padding: '5px 12px',
                  backgroundColor: isReprocessing ? '#9ca3af' : '#f59e0b',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: isReprocessing ? 'not-allowed' : 'pointer',
                }}
              >
                {isReprocessing ? 'Reprocessando...' : 'Reprocessar'}
              </button>
            )}
          </div>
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
                backgroundColor: activeTab === tab.id ? '#3f48cc' : 'transparent',
                color: activeTab === tab.id ? 'white' : '#64748b',
                borderBottom: activeTab === tab.id ? '2px solid #3f48cc' : '2px solid transparent',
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
            {/* Timeline de transições */}
            <div style={{ backgroundColor: 'white', padding: '16px', borderRadius: '8px', marginBottom: '16px' }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: '13px', fontWeight: 600, color: '#0f172a' }}>Linha do Tempo</h4>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                {[
                  { label: 'Criado', ts: selectedLog.createdAt, always: true },
                  { label: 'Enviado', ts: selectedLog.processedAt, always: false },
                  { label: selectedLog.status.toUpperCase(), ts: selectedLog.updatedAt !== selectedLog.createdAt ? selectedLog.updatedAt : undefined, always: true },
                ].filter(s => s.always || s.ts).map((step, i, arr) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '11px', fontWeight: 700, color: '#374151' }}>{step.label}</div>
                      {step.ts && (
                        <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                          {new Date(step.ts).toLocaleString('pt-BR')}
                        </div>
                      )}
                    </div>
                    {i < arr.length - 1 && (
                      <div style={{ color: '#cbd5e1', fontSize: '16px', userSelect: 'none' }}>→</div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Error Message / error */}
            {(selectedLog.errorMessage || selectedLog.error) && (
              <div style={{ backgroundColor: 'white', padding: '16px', borderRadius: '8px', marginBottom: '16px', borderLeft: '3px solid #ef4444' }}>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: 600, color: '#991b1b' }}>Erro</h4>
                <pre style={{ margin: 0, padding: '8px', backgroundColor: '#fef2f2', borderRadius: '4px', fontSize: '12px', overflow: 'auto', color: '#7f1d1d', fontFamily: 'monospace', lineHeight: '1.4', maxHeight: '200px', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {selectedLog.errorMessage || selectedLog.error}
                </pre>
              </div>
            )}

            {/* Metadados */}
            <div style={{ backgroundColor: 'white', padding: '16px', borderRadius: '8px', marginBottom: '16px' }}>
              <h4 style={{ margin: '0 0 12px 0', fontSize: '13px', fontWeight: 600, color: '#0f172a' }}>Metadados</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px', color: '#475569' }}>
                {selectedLog.mappingRuleVersion && (
                  <div><span style={{ fontWeight: 600 }}>Versão de regra:</span> {selectedLog.mappingRuleVersion}</div>
                )}
                {selectedLog.retryCount !== undefined && selectedLog.retryCount > 0 && (
                  <div><span style={{ fontWeight: 600 }}>Tentativas:</span> {selectedLog.retryCount}</div>
                )}
                {selectedLog.environment && (
                  <div><span style={{ fontWeight: 600 }}>Ambiente:</span> {selectedLog.environment}</div>
                )}
                {selectedLog.integrationId && (
                  <div><span style={{ fontWeight: 600 }}>Ticket Avalara:</span> <code style={{ fontFamily: 'monospace', fontSize: '12px', backgroundColor: '#f1f5f9', padding: '1px 4px', borderRadius: '3px' }}>{selectedLog.integrationId}</code></div>
                )}
                {selectedLog.chaveAcesso && (
                  <div>
                    <span style={{ fontWeight: 600 }}>Chave de acesso:</span>
                    <div style={{ fontFamily: 'monospace', fontSize: '11px', backgroundColor: '#f8fafc', padding: '6px 8px', borderRadius: '4px', marginTop: '4px', wordBreak: 'break-all', border: '1px solid #e2e8f0', color: '#0f172a' }}>
                      {selectedLog.chaveAcesso}
                    </div>
                  </div>
                )}
              </div>
            </div>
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
                {downloadJsonStatus === 'success' && (
                  <span style={{ fontSize: '12px', color: '#16a34a', fontWeight: 600 }}>Download iniciado</span>
                )}
                {downloadJsonStatus === 'error' && (
                  <span style={{ fontSize: '12px', color: '#dc2626', fontWeight: 600 }}>Erro no download</span>
                )}

                <button
                  type="button"
                  onClick={handleDownloadJson}
                  disabled={!resolvedJsonForView}
                  style={{
                    border: '1px solid #dbe3f0',
                    backgroundColor: resolvedJsonForView ? '#f8fbff' : '#f3f4f6',
                    color: resolvedJsonForView ? '#1d4ed8' : '#9ca3af',
                    borderRadius: '6px',
                    padding: '6px 10px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: resolvedJsonForView ? 'pointer' : 'not-allowed',
                  }}
                >
                  ⬇️ Download JSON
                </button>

                <button
                  type="button"
                  onClick={handleCopyJson}
                  disabled={!resolvedJsonForView}
                  style={{
                    border: '1px solid #dbe3f0',
                    backgroundColor: resolvedJsonForView ? '#f8fbff' : '#f3f4f6',
                    color: resolvedJsonForView ? '#1d4ed8' : '#9ca3af',
                    borderRadius: '6px',
                    padding: '6px 10px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: resolvedJsonForView ? 'pointer' : 'not-allowed',
                  }}
                >
                  📋 Copiar JSON
                </button>
              </div>
            </div>

            {loadingJsonFromStorage ? (
              <div style={{ color: '#64748b', fontSize: '12px', padding: '12px 0' }}>
                ⏳ Carregando JSON processado...
              </div>
            ) : resolvedJsonForView ? (
              <pre style={{
                margin: 0,
                padding: '12px',
                backgroundColor: '#0f172a',
                borderRadius: '4px',
                fontSize: '11px',
                overflow: 'auto',
                color: '#e2e8f0',
                fontFamily: '"Courier New", monospace',
                lineHeight: '1.5',
                maxHeight: '100%',
                border: '1px solid #e5e7eb',
                wordBreak: 'break-word',
                whiteSpace: 'pre-wrap',
              }}>
                {resolvedJsonForView}
              </pre>
            ) : (
              <div style={{ color: '#999', fontSize: '12px', padding: '20px', textAlign: 'center', backgroundColor: '#f9fafb', borderRadius: '4px' }}>
                ❌ Nenhum JSON processado para este log
              </div>
            )}

            {jsonStorageError && (
              <div style={{
                marginTop: '10px',
                padding: '10px',
                borderRadius: '6px',
                border: '1px solid #fecaca',
                backgroundColor: '#fef2f2',
                color: '#991b1b',
                fontSize: '12px'
              }}>
                ⚠️ {jsonStorageError}
              </div>
            )}

            <div style={{ marginTop: '14px' }}>
              <h4 style={{ margin: '0 0 10px 0', fontSize: '13px', fontWeight: '600', color: '#0f172a' }}>
                Resposta da API
              </h4>

              {loadingResponse ? (
                <div style={{ color: '#64748b', fontSize: '12px', padding: '8px 0' }}>
                  ⏳ Carregando resposta da API...
                </div>
              ) : responseContent ? (
                <pre style={{
                  margin: 0,
                  padding: '12px',
                  backgroundColor: '#111827',
                  borderRadius: '4px',
                  fontSize: '11px',
                  overflow: 'auto',
                  color: '#f1f5f9',
                  fontFamily: '"Courier New", monospace',
                  lineHeight: '1.5',
                  maxHeight: '280px',
                  border: '1px solid #1f2937',
                  wordBreak: 'break-word',
                  whiteSpace: 'pre-wrap',
                }}>
                  {prettyJsonText(responseContent)}
                </pre>
              ) : (
                <div style={{ color: '#64748b', fontSize: '12px', padding: '10px 0' }}>
                  {selectedLog.responseFileName ? 'Resposta nao encontrada no Storage.' : 'Nenhuma resposta de API registrada para este log.'}
                </div>
              )}

              {responseError && (
                <div style={{
                  marginTop: '10px',
                  padding: '10px',
                  borderRadius: '6px',
                  border: '1px solid #fecaca',
                  backgroundColor: '#fef2f2',
                  color: '#991b1b',
                  fontSize: '12px'
                }}>
                  ⚠️ {responseError}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'logs' && (
          <div style={{
            backgroundColor: 'white',
            padding: '16px',
            borderRadius: '8px',
          }}>
            <h4 style={{ margin: '0 0 12px 0', fontSize: '13px', fontWeight: '600', color: '#0f172a' }}>
              Logs de Processamento ({visibleProcessLogs.length})
            </h4>
            {visibleProcessLogs.length > 0 ? (
              <div style={{
                maxHeight: '100%',
                overflow: 'auto',
                backgroundColor: '#f9fafb',
                borderRadius: '4px',
                padding: '8px',
                border: '1px solid #e5e7eb',
              }}>
                {visibleProcessLogs.map((logEntry: string, idx: number) => (
                  <div key={idx} style={{
                    fontSize: '12px',
                    color: '#475569',
                    fontFamily: 'monospace',
                    padding: '4px 0',
                    borderBottom: idx < visibleProcessLogs.length - 1 ? '1px solid #e5e7eb' : 'none',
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
