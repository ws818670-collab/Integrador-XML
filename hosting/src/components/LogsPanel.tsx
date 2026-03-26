import { Fragment, useState } from 'react';

interface Log {
  id: string;
  fileName: string;
  modelo: string;
  status: 'pending' | 'processing' | 'success' | 'failed';
  correlationId?: string;
  error?: string;
  processLogs?: string[];
  jsonFileName?: string;
  responseFileName?: string;
  createdAt: string;
  updatedAt: string;
}

interface LogsPanelProps {
  logs: Log[];
}

export function LogsPanel({ logs }: LogsPanelProps) {
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [viewingJsonId, setViewingJsonId] = useState<string | null>(null);
  const [jsonContent, setJsonContent] = useState<string>('');
  const [jsonFormatted, setJsonFormatted] = useState<string>('');
  const [jsonSummary, setJsonSummary] = useState<Array<{ label: string; value: string }>>([]);
  const [jsonViewMode, setJsonViewMode] = useState<'summary' | 'full'>('summary');
  const [loadingJson, setLoadingJson] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [logsViewMode, setLogsViewMode] = useState<'executive' | 'technical'>('executive');
  const [statusFilter, setStatusFilter] = useState<'all' | Log['status']>('all');
  const [modeloFilter, setModeloFilter] = useState<'all' | '55' | '57'>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const shouldHideLogLine = (line: string) => {
    const text = (line || '').trim();
    const hiddenStarts: string[] = [];

    return hiddenStarts.some((prefix) => text.startsWith(prefix));
  };

  const getStatusIcon = (status: Log['status']) => {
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

  const getStatusLabel = (status: Log['status']) => {
    const labels: Record<Log['status'], string> = {
      success: 'Sucesso',
      failed: 'Falha',
      processing: 'Processando',
      pending: 'Pendente'
    };
    return labels[status];
  };

  const getNestedValue = (obj: unknown, path: string): string | null => {
    if (!obj || typeof obj !== 'object') return null;
    const parts = path.split('.');
    let current: any = obj;
    for (const part of parts) {
      if (part === 'length' && Array.isArray(current)) {
        return String(current.length);
      }
      if (current && typeof current === 'object' && part in current) {
        current = current[part];
        continue;
      }
      return null;
    }
    if (typeof current === 'string' || typeof current === 'number' || typeof current === 'boolean') {
      return String(current);
    }
    return null;
  };

  const buildJsonSummary = (rawJson: string) => {
    try {
      const parsed = JSON.parse(rawJson);
      const summaryFields = [
        { label: 'Documento', paths: ['docType', 'documentType', 'type'] },
        { label: 'Data', paths: ['documentDate', 'date', 'issueDate'] },
        { label: 'Empresa', paths: ['companyCode', 'companyId', 'company'] },
        { label: 'Cliente', paths: ['customerCode', 'customerId', 'customer'] },
        { label: 'Total', paths: ['totalAmount', 'total', 'amount'] },
        { label: 'Moeda', paths: ['currency', 'currencyCode'] },
        { label: 'Itens', paths: ['lines.length', 'items.length', 'details.length'] }
      ];

      const summary = summaryFields.map((field) => {
        const found = field.paths
          .map((path) => getNestedValue(parsed, path))
          .find((value) => value !== null && value !== undefined);
        return {
          label: field.label,
          value: found ?? 'N/D'
        };
      });

      setJsonSummary(summary);
      setJsonFormatted(JSON.stringify(parsed, null, 2));
    } catch {
      setJsonSummary([]);
      setJsonFormatted(rawJson);
    }
  };

  const escapeHtml = (value: string) => value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const highlightJson = (value: string) => {
    const escaped = escapeHtml(value);
    return escaped
      .replace(/(".*?"\s*:)/g, '<span style="color:#93c5fd">$1</span>')
      .replace(/:\s*"(.*?)"/g, ': <span style="color:#fbbf24">"$1"</span>')
      .replace(/\b(-?\d+(?:\.\d+)?)\b/g, '<span style="color:#a7f3d0">$1</span>')
      .replace(/\b(true|false|null)\b/g, '<span style="color:#fca5a5">$1</span>');
  };

  const handleViewJson = async (log: Log) => {
    if (!log.jsonFileName) {
      alert('⚠️ JSON de envio não encontrado para este log.');
      return;
    }

    console.log('👁️ Visualizando JSON do caminho:', log.jsonFileName);

    try {
      setLoadingJson(log.id);
      const { getStorageFileContent } = await import('../services/xmlService');
      const content = await getStorageFileContent(log.jsonFileName);
      setJsonContent(content);
      buildJsonSummary(content);
      setJsonViewMode('summary');
      setViewingJsonId(log.id);
      setCopied(false);
      console.log('✅ JSON carregado para visualização');
    } catch (error) {
      console.error('❌ Erro ao carregar JSON:', error);
      alert(`❌ Erro ao carregar JSON: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoadingJson(null);
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('❌ Erro ao copiar JSON:', error);
      alert('❌ Erro ao copiar JSON para a área de transferência');
    }
  };

  const buildExportText = (items: Log[]) => {
    const lines: string[] = [];
    lines.push('INTEGRADOR XML NFE - HISTORICO DE LOGS');
    lines.push(`Gerado em: ${new Date().toLocaleString('pt-BR')}`);
    lines.push(`Total: ${items.length} registro(s)`);
    lines.push('');

    items.forEach((log, index) => {
      lines.push(`=== LOG ${index + 1} ===`);
      lines.push(`Arquivo: ${log.fileName}`);
      lines.push(`Modelo: ${log.modelo}`);
      lines.push(`Status: ${log.status}`);
      lines.push(`Criado em: ${log.createdAt || '-'}`);
      lines.push(`Atualizado em: ${log.updatedAt || '-'}`);
      if (log.correlationId) {
        lines.push(`CorrelationId: ${log.correlationId}`);
      }
      if (log.error) {
        lines.push(`Erro: ${log.error}`);
      }
      if (logsViewMode === 'technical' && log.processLogs?.length) {
        const visibleProcessLogs = log.processLogs.filter((entry) => !shouldHideLogLine(entry));
        lines.push('Logs tecnicos:');
        visibleProcessLogs.forEach((entry) => lines.push(`  - ${entry}`));
      }
      lines.push('');
    });

    return lines.join('\n');
  };

  const handleExportTxt = () => {
    const exportText = buildExportText(filteredLogs);
    const blob = new Blob([exportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logs_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const parseDate = (value: string): Date | null => {
    if (!value) return null;
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? new Date(parsed) : null;
  };

  const filteredLogs = logs.filter((log) => {
    if (statusFilter !== 'all' && log.status !== statusFilter) return false;
    if (modeloFilter !== 'all' && log.modelo !== modeloFilter) return false;

    const createdAt = parseDate(log.createdAt);
    if (!createdAt) return false;

    if (startDate) {
      const start = parseDate(startDate);
      if (start && createdAt < start) return false;
    }

    if (endDate) {
      const end = parseDate(endDate);
      if (end) {
        end.setHours(23, 59, 59, 999);
        if (createdAt > end) return false;
      }
    }

    return true;
  });

  return (
    <div className="logs-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <h2>📊 Histórico de Integrações</h2>
        <div style={{ display: 'flex', gap: '6px', backgroundColor: '#f1f5f9', padding: '4px', borderRadius: '6px' }}>
          <button
            onClick={() => setLogsViewMode('executive')}
            style={{
              padding: '6px 12px',
              backgroundColor: logsViewMode === 'executive' ? '#3b82f6' : 'transparent',
              color: logsViewMode === 'executive' ? 'white' : '#475569',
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
            onClick={() => setLogsViewMode('technical')}
            style={{
              padding: '6px 12px',
              backgroundColor: logsViewMode === 'technical' ? '#3b82f6' : 'transparent',
              color: logsViewMode === 'technical' ? 'white' : '#475569',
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
      <p style={{ color: '#64748b', fontSize: '14px', marginBottom: '20px' }}>
        {logs.length === 0 
          ? 'Nenhuma integração foi processada ainda'
          : `Mostrando ${filteredLogs.length} de ${logs.length} integração(ões)`
        }
      </p>

      {logs.length > 0 && (
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '16px',
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '8px',
          padding: '12px'
        }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '12px', color: '#64748b' }}>Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
            >
              <option value="all">Todos</option>
              <option value="success">Sucesso</option>
              <option value="failed">Falha</option>
              <option value="processing">Processando</option>
              <option value="pending">Pendente</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '12px', color: '#64748b' }}>Modelo</label>
            <select
              value={modeloFilter}
              onChange={(e) => setModeloFilter(e.target.value as typeof modeloFilter)}
              style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
            >
              <option value="all">Todos</option>
              <option value="55">Modelo 55</option>
              <option value="57">Modelo 57</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '12px', color: '#64748b' }}>Data inicial</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '12px', color: '#64748b' }}>Data final</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button
              onClick={() => {
                setStatusFilter('all');
                setModeloFilter('all');
                setStartDate('');
                setEndDate('');
              }}
              className="btn btn-sm btn-secondary"
              style={{ height: '32px' }}
            >
              Limpar filtros
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button
              onClick={handleExportTxt}
              className="btn btn-sm btn-primary"
              style={{ height: '32px' }}
              disabled={filteredLogs.length === 0}
            >
              ⬇️ Exportar TXT
            </button>
          </div>
        </div>
      )}

      {logs.length === 0 ? (
        <div className="empty-state">
          <div style={{ fontSize: '24px', marginBottom: '8px' }}>📋</div>
          <p>Nenhuma integração registrada</p>
          <p style={{ fontSize: '12px', marginTop: '4px' }}>
            Execute um processamento para ver o histórico aqui
          </p>
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="empty-state">
          <div style={{ fontSize: '24px', marginBottom: '8px' }}>🔎</div>
          <p>Nenhum log encontrado com os filtros atuais</p>
          <p style={{ fontSize: '12px', marginTop: '4px' }}>
            Ajuste os filtros ou limpe para ver todos os registros
          </p>
        </div>
      ) : (
        <div className="logs-table-container">
          <table className="logs-table">
            <thead>
              <tr>
                <th style={{ width: '15%' }}>Status</th>
                <th style={{ width: '35%' }}>Arquivo</th>
                <th style={{ width: '20%' }}>Modelo</th>
                <th style={{ width: '20%' }}>Data</th>
                <th style={{ width: '10%' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((log) => (
                <Fragment key={log.id}>
                  <tr>
                    <td>
                      <div className="status-cell">
                        <span className="status-icon">{getStatusIcon(log.status)}</span>
                        <span className="status-label">{getStatusLabel(log.status)}</span>
                      </div>
                    </td>
                    <td style={{ fontSize: '13px', color: '#1a202c', fontWeight: '500' }}>
                      {log.fileName}
                      {logsViewMode === 'executive' && (
                        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                          {log.status === 'success' && 'Processado com sucesso'}
                          {log.status === 'failed' && `Erro: ${log.error || 'Falha no processamento'}`}
                          {log.status === 'processing' && 'Em processamento'}
                          {log.status === 'pending' && 'Aguardando processamento'}
                        </div>
                      )}
                      {logsViewMode === 'technical' && log.correlationId && (
                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                          CorrelationId: {log.correlationId}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`environment-badge ${log.modelo === '55' ? 'sandbox' : ''}`}>
                        {log.modelo === '55' ? '📄' : '🚚'} Modelo {log.modelo}
                      </span>
                    </td>
                    <td style={{ fontSize: '13px', color: '#64748b' }}>
                      {(() => {
                        if (!log.createdAt) return '-';
                        try {
                          const time = Date.parse(log.createdAt);
                          if (Number.isFinite(time)) {
                            return new Date(time).toLocaleString('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit'
                            });
                          }
                        } catch (e) {
                          console.error('Erro ao formatar data:', log.createdAt, e);
                        }
                        return '-';
                      })()}
                    </td>
                    <td>
                      {logsViewMode === 'technical' ? (
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button
                            className="btn btn-sm btn-secondary"
                            title="Ver logs do processo"
                            onClick={() => setExpandedLogId(expandedLogId === log.id ? null : log.id)}
                          >
                            {expandedLogId === log.id ? '⬆️ Logs' : '⬇️ Logs'}
                          </button>
                          <button
                            className="btn btn-sm btn-success"
                            title="Visualizar JSON enviado"
                            onClick={() => handleViewJson(log)}
                            disabled={!log.jsonFileName || loadingJson === log.id}
                          >
                            {loadingJson === log.id ? '⏳' : '👁️ Visualizar JSON'}
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: '12px', color: '#94a3b8' }}>Resumo</span>
                      )}
                    </td>
                  </tr>
                  {logsViewMode === 'technical' && expandedLogId === log.id && (
                    <tr>
                      <td colSpan={5}>
                        {(() => {
                          const visibleProcessLogs = (log.processLogs || []).filter((entry) => !shouldHideLogLine(entry));
                          return (
                        <div
                          style={{
                            background: '#0f172a',
                            color: '#e2e8f0',
                            borderRadius: '8px',
                            padding: '14px',
                            marginTop: '8px'
                          }}
                        >
                          <div style={{ marginBottom: '8px', fontWeight: 600 }}>📋 Logs do Processo</div>
                          {visibleProcessLogs.length > 0 ? (
                            <pre
                              style={{
                                whiteSpace: 'pre-wrap',
                                fontSize: '12px',
                                lineHeight: 1.4,
                                margin: 0
                              }}
                            >
                              {visibleProcessLogs.join('\n')}
                            </pre>
                          ) : (
                            <div style={{ fontSize: '12px', opacity: 0.8 }}>
                              Nenhum log detalhado disponível para este processamento.
                            </div>
                          )}
                          {log.error && (
                            <div style={{ marginTop: '10px', color: '#fca5a5', fontSize: '12px' }}>
                              <strong>Erro:</strong> {log.error}
                            </div>
                          )}
                        </div>
                          );
                        })()}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal de visualização do JSON */}
      {viewingJsonId && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px'
          }}
          onClick={() => setViewingJsonId(null)}
        >
          <div
            style={{
              background: '#1e293b',
              borderRadius: '12px',
              maxWidth: '1000px',
              width: '100%',
              height: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.5)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                padding: '16px 24px',
                borderBottom: '1px solid #334155',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}
            >
              <h3 style={{ margin: 0, color: '#f1f5f9', fontSize: '18px' }}>
                📄 JSON Enviado ao Tax Compliance
              </h3>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: '6px', backgroundColor: '#0f172a', padding: '4px', borderRadius: '6px' }}>
                  <button
                    onClick={() => setJsonViewMode('summary')}
                    style={{
                      background: jsonViewMode === 'summary' ? '#3b82f6' : 'transparent',
                      color: jsonViewMode === 'summary' ? 'white' : '#94a3b8',
                      border: 'none',
                      padding: '6px 10px',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '12px'
                    }}
                  >
                    🧾 Resumo
                  </button>
                  <button
                    onClick={() => setJsonViewMode('full')}
                    style={{
                      background: jsonViewMode === 'full' ? '#3b82f6' : 'transparent',
                      color: jsonViewMode === 'full' ? 'white' : '#94a3b8',
                      border: 'none',
                      padding: '6px 10px',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '12px'
                    }}
                  >
                    ⚙️ JSON Completo
                  </button>
                </div>
                <button
                  onClick={handleCopyJson}
                  style={{
                    background: copied ? '#10b981' : '#3b82f6',
                    border: 'none',
                    color: 'white',
                    fontSize: '14px',
                    cursor: 'pointer',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    fontWeight: '500',
                    transition: 'background 0.2s'
                  }}
                  title="Copiar JSON"
                >
                  {copied ? '✓ Copiado!' : '📋 Copiar JSON'}
                </button>
                <button
                  onClick={() => setViewingJsonId(null)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#94a3b8',
                    fontSize: '24px',
                    cursor: 'pointer',
                    padding: '4px 8px',
                    lineHeight: 1
                  }}
                  title="Fechar"
                >
                  ×
                </button>
              </div>
            </div>
            <div
              style={{
                padding: '20px',
                overflowY: 'auto',
                flex: 1
              }}
            >
              {jsonViewMode === 'summary' ? (
                <div style={{ display: 'grid', gap: '12px' }}>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: '12px'
                  }}>
                    {jsonSummary.map((item) => (
                      <div
                        key={item.label}
                        style={{
                          background: '#0f172a',
                          border: '1px solid #1e293b',
                          borderRadius: '8px',
                          padding: '12px'
                        }}
                      >
                        <div style={{ fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>{item.label}</div>
                        <div style={{ fontSize: '14px', color: '#e2e8f0', fontWeight: 600 }}>{item.value}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{
                    background: '#0f172a',
                    border: '1px solid #1e293b',
                    borderRadius: '8px',
                    padding: '12px',
                    color: '#94a3b8',
                    fontSize: '12px'
                  }}>
                    Tamanho do JSON: {jsonContent.length} caracteres
                  </div>
                </div>
              ) : (
                <pre
                  style={{
                    background: '#0f172a',
                    color: '#e2e8f0',
                    padding: '16px',
                    borderRadius: '8px',
                    fontSize: '13px',
                    lineHeight: 1.6,
                    margin: 0,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word'
                  }}
                  dangerouslySetInnerHTML={{ __html: highlightJson(jsonFormatted || jsonContent) }}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
