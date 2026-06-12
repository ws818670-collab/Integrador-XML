import { useSearchParams } from 'react-router-dom';
import { LogsList } from '../components/LogsList';
import { LogDetail } from '../components/LogDetail';
import { useLogs, useClients, useAuth } from '../context';
import { useEffect, useMemo, useState } from 'react';
import { deleteIntegrationLogs, fetchAllLogsForExport, type IntegrationLog } from '../services/xmlService';

const STATUS_OPTIONS = [
  { value: 'all',        label: 'Todos' },
  { value: 'PENDING',    label: 'Aguardando' },
  { value: 'PROCESSING', label: 'Processando' },
  { value: 'SENT',       label: 'Enviado' },
  { value: 'confirmed',  label: 'Confirmado' },
  { value: 'success',    label: 'Sucesso (legado)' },
  { value: 'rejected',   label: 'Rejeitado' },
  { value: 'FAILED',     label: 'Falhou' },
  { value: 'failed',     label: 'Falhou (legado)' },
];

/**
 * LogsPage: Página de histórico com layout Master-Detail
 * Deep link: /logs
 * Lado esquerdo: lista de integrações
 * Lado direito: detalhes do log selecionado
 */
export function LogsPage() {
  const [searchParams] = useSearchParams();
  const { refreshLogs, integrationLogs, isLogsLoading } = useLogs();
  const { clients, selectedClientId } = useClients();
  const { userProfile } = useAuth();
  const isAdmin = userProfile?.role === 'admin';
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [executionDay, setExecutionDay] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [noteNumber, setNoteNumber] = useState('');
  const [noteKey, setNoteKey] = useState('');
  const [filtersExpanded, setFiltersExpanded] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [modeloFilter, setModeloFilter] = useState<'all' | '55' | '57'>('all');
  const [envFilter, setEnvFilter] = useState<'all' | 'sandbox' | 'production'>('all');
  const [selectedLogIds, setSelectedLogIds] = useState<Set<string>>(new Set());
  const [isDeletingLogs, setIsDeletingLogs] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const selectedClientName = clients.find((client) => client.id === selectedClientId)?.name;

  useEffect(() => {
    const statusParam = searchParams.get('status');
    const periodParam = searchParams.get('period');

    if (statusParam && STATUS_OPTIONS.some(o => o.value === statusParam)) {
      setStatusFilter(statusParam);
    }

    if (periodParam === 'today') {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      setExecutionDay(`${y}-${m}-${d}`);
    }

    if (periodParam === '7d' || periodParam === '30d') {
      const now = new Date();
      const days = periodParam === '7d' ? 7 : 30;
      const start = new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
      const pad = (n: number) => String(n).padStart(2, '0');
      const toDateTimeLocal = (date: Date) => {
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T00:00`;
      };
      setPeriodStart(toDateTimeLocal(start));
      setPeriodEnd(toDateTimeLocal(now));
    }
  }, [searchParams]);

  const toLocalDateStr = (value: string | Date) => {
    const d = new Date(value);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const findStringByKeys = (obj: unknown, keys: string[]): string | null => {
    if (!obj || typeof obj !== 'object') return null;

    const stack: unknown[] = [obj];
    const lowerKeys = keys.map((k) => k.toLowerCase());

    while (stack.length > 0) {
      const current = stack.pop();
      if (!current || typeof current !== 'object') continue;

      if (Array.isArray(current)) {
        current.forEach((item) => stack.push(item));
        continue;
      }

      const entries = Object.entries(current as Record<string, unknown>);
      for (const [key, value] of entries) {
        if (lowerKeys.includes(key.toLowerCase()) && value != null) {
          return String(value);
        }
        if (value && typeof value === 'object') {
          stack.push(value);
        }
      }
    }

    return null;
  };

  const extractNoteKey = (log: IntegrationLog): string => {
    const raw = [
      log.correlationId,
      log.fileName,
      log.jsonFileName,
      log.responseFileName,
      log.jsonData ? JSON.stringify(log.jsonData) : '',
    ]
      .filter(Boolean)
      .join(' ');

    const keyMatch = raw.match(/\b\d{44}\b/);
    return keyMatch?.[0] || '';
  };

  const extractNfNumeroFromChave = (chave: string): string => {
    if (chave.length !== 44) return '';
    return String(parseInt(chave.substring(25, 34), 10));
  };

  const extractNoteNumber = (log: IntegrationLog): string => {
    // log.numero é o campo estruturado salvo pelo backend — fonte mais confiável
    if (log.numero) return log.numero;

    // Fallback 1: extrai nNF da chave de acesso (posições 26-34 base 1)
    const chave = log.chaveAcesso || extractNoteKey(log);
    if (chave.length === 44) return extractNfNumeroFromChave(chave);

    // Fallback 2: busca em jsonData, mas limita a 9 dígitos (max nNF)
    const fromJson = findStringByKeys(log.jsonData, ['nNF', 'nCT', 'numeroNota', 'invoiceNumber']);
    if (fromJson) {
      const digits = fromJson.replace(/\D/g, '');
      if (digits.length > 0 && digits.length <= 9) return digits;
    }

    const byName = [log.fileName, log.jsonFileName, log.responseFileName]
      .filter(Boolean)
      .join(' ')
      .match(/(?:nota|nfe|nf|numero|num)[^\d]{0,4}(\d{1,9})/i);

    return byName?.[1] || '';
  };

  const applyFilters = (logs: IntegrationLog[]) => {
    return logs.filter((log) => {
      const createdAt = new Date(log.createdAt);
      if (executionDay && toLocalDateStr(createdAt) !== executionDay) return false;
      if (periodStart) {
        const start = new Date(periodStart);
        if (!Number.isNaN(start.getTime()) && createdAt < start) return false;
      }
      if (periodEnd) {
        const end = new Date(periodEnd);
        if (!Number.isNaN(end.getTime()) && createdAt > end) return false;
      }
      if (noteNumber.trim()) {
        const target = noteNumber.replace(/\D/g, '');
        const value = extractNoteNumber(log);
        if (!value || !value.includes(target)) return false;
      }
      if (noteKey.trim()) {
        const target = noteKey.replace(/\D/g, '');
        const value = extractNoteKey(log);
        if (!value || !value.includes(target)) return false;
      }
      if (statusFilter !== 'all' && log.status !== statusFilter) return false;
      if (modeloFilter !== 'all' && log.modelo !== modeloFilter) return false;
      if (envFilter !== 'all' && log.environment !== envFilter) return false;
      return true;
    });
  };

  const filteredLogs = useMemo(
    () => applyFilters(integrationLogs || []),
    [integrationLogs, executionDay, periodStart, periodEnd, noteNumber, noteKey, statusFilter, modeloFilter, envFilter] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const buildCSVRows = (logs: IntegrationLog[]) => {
    const header = ['Numero', 'Serie', 'Modelo', 'Chave Acesso', 'Ticket Avalara', 'Status', 'Ambiente', 'Data Envio'];
    const rows = logs.map((log) => {
      const numero = extractNoteNumber(log);
      const chave = log.chaveAcesso || extractNoteKey(log) || '';
      const serieFromChave = chave.length === 44 ? String(parseInt(chave.substring(22, 25), 10)) : '';
      const serie = log.serie || serieFromChave || '';
      const ticket = log.integrationId || '';
      const statusLabel = log.status === 'success' ? 'Sucesso'
        : log.status === 'failed' ? 'Falha'
        : log.status === 'pending' ? 'Pendente'
        : 'Processando';
      const ambiente = log.environment === 'production' ? 'Produção' : 'Sandbox';
      const data = new Date(log.createdAt).toLocaleString('pt-BR');
      return [numero, serie, log.modelo, chave, ticket, statusLabel, ambiente, data]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(';');
    });
    return [header.join(';'), ...rows].join('\r\n');
  };

  const exportCSV = async () => {
    if (!selectedClientId || isExporting) return;
    setIsExporting(true);
    try {
      const allLogs = await fetchAllLogsForExport(selectedClientId);
      const toExport = hasActiveFilters ? applyFilters(allLogs) : allLogs;
      const csv = buildCSVRows(toExport);
      const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `integracao_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  const clearFilters = () => {
    setExecutionDay('');
    setPeriodStart('');
    setPeriodEnd('');
    setNoteNumber('');
    setNoteKey('');
    setStatusFilter('all');
    setModeloFilter('all');
    setEnvFilter('all');
  };

  const hasActiveFilters = Boolean(
    executionDay ||
    periodStart ||
    periodEnd ||
    noteNumber.trim() ||
    noteKey.trim() ||
    statusFilter !== 'all' ||
    modeloFilter !== 'all' ||
    envFilter !== 'all'
  );

  const activeFiltersCount = [
    executionDay,
    periodStart,
    periodEnd,
    noteNumber.trim(),
    noteKey.trim(),
    statusFilter !== 'all' ? statusFilter : '',
    modeloFilter !== 'all' ? modeloFilter : '',
    envFilter !== 'all' ? envFilter : '',
  ].filter(Boolean).length;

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

  const handleDeleteSelected = async () => {
    if (!selectedClientId || selectedLogIds.size === 0) return;
    const count = selectedLogIds.size;
    if (!window.confirm(`Deseja apagar ${count} log(s) selecionado(s)? Esta ação não pode ser desfeita.`)) return;
    setIsDeletingLogs(true);
    try {
      await deleteIntegrationLogs(selectedClientId, Array.from(selectedLogIds));
      setSelectedLogIds(new Set());
      await refreshLogs();
    } catch (error: any) {
      console.error('[LogsPage] Erro ao deletar logs:', error);
      alert(`Erro ao apagar logs: ${error?.message || 'erro desconhecido'}`);
    } finally {
      setIsDeletingLogs(false);
    }
  };

  return (
    <div className="logs-page-shell" style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      width: '100%',
    }}>
      {/* Header */}
      <div className="reveal-section reveal-delay-1 logs-header-surface" style={{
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
          <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#475569' }}>
            {selectedClientName
              ? `Exibindo apenas integrações do cliente selecionado: ${selectedClientName}`
              : 'Selecione um cliente no topo para filtrar os logs'}
          </p>
        </div>
        
        <button
          onClick={exportCSV}
          disabled={!selectedClientId || isExporting}
          style={{
            padding: '10px 20px',
            backgroundColor: !selectedClientId || isExporting ? '#9ca3af' : '#16a34a',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            fontSize: '14px',
            fontWeight: '600',
            cursor: !selectedClientId || isExporting ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.2s',
            opacity: isExporting ? 0.7 : 1,
          }}
          onMouseEnter={(e) => { if (selectedClientId && !isExporting) e.currentTarget.style.backgroundColor = '#15803d'; }}
          onMouseLeave={(e) => { if (selectedClientId && !isExporting) e.currentTarget.style.backgroundColor = '#16a34a'; }}
          title={isExporting ? 'Exportando...' : 'Exportar todos os registros para CSV'}
        >
          {isExporting ? '⏳ Exportando...' : '📥 Exportar CSV'}
        </button>

        <button
          className="experience-action-btn"
          onClick={handleRefresh}
          disabled={isRefreshing}
          style={{
            padding: '10px 20px',
            backgroundColor: isRefreshing ? '#6b7280' : '#3f48cc',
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
              e.currentTarget.style.backgroundColor = '#343cb0';
            }
          }}
          onMouseLeave={(e) => {
            if (!isRefreshing) {
              e.currentTarget.style.backgroundColor = '#3f48cc';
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

        {selectedLogIds.size > 0 && (
          <button
            className="experience-danger-btn"
            onClick={handleDeleteSelected}
            disabled={isDeletingLogs}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              backgroundColor: isDeletingLogs ? '#6b7280' : '#dc2626',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: isDeletingLogs ? 'not-allowed' : 'pointer',
              opacity: isDeletingLogs ? 0.9 : 1,
              transition: 'background-color 0.2s',
            }}
          >
            {isDeletingLogs ? '⏳ Apagando...' : `🗑️ Apagar (${selectedLogIds.size})`}
          </button>
        )}
      </div>

      {/* Filtros */}
      <div className="reveal-section reveal-delay-2 logs-filter-surface" style={{
        padding: '12px 20px',
        borderBottom: '1px solid #e2e8f0',
        backgroundColor: '#f8fafc',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setFiltersExpanded((prev) => !prev)}
              style={{
                padding: '8px 10px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#334155',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
              title={filtersExpanded ? 'Recolher filtros' : 'Expandir filtros'}
            >
              🔎 Filtros {filtersExpanded ? '▲' : '▼'}
            </button>
            {activeFiltersCount > 0 && (
              <span style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>
                {activeFiltersCount} ativo(s)
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={clearFilters}
              style={{
                padding: '8px 10px',
                border: hasActiveFilters ? '1px solid #fca5a5' : '1px solid #cbd5e1',
                backgroundColor: hasActiveFilters ? '#fff1f2' : 'white',
                color: hasActiveFilters ? '#b91c1c' : '#334155',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
              title="Remove todos os filtros ativos"
            >
              🧹 Limpar Filtros
            </button>
            <span style={{ fontSize: '12px', color: '#334155', fontWeight: 600 }}>
              {filteredLogs.length} resultado(s)
            </span>
          </div>
        </div>

        {filtersExpanded && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '12px',
            alignItems: 'end',
          }}>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Dia</label>
              <input type="date" value={executionDay} onChange={(e) => setExecutionDay(e.target.value)} style={{ width: '100%', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '12px' }} />
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Periodo inicio</label>
              <input type="datetime-local" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} style={{ width: '100%', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '12px' }} />
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Periodo fim</label>
              <input type="datetime-local" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} style={{ width: '100%', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '12px' }} />
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Numero da nota</label>
              <input type="text" value={noteNumber} onChange={(e) => setNoteNumber(e.target.value)} placeholder="Ex: 12345" style={{ width: '100%', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '12px' }} />
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Chave da nota</label>
              <input type="text" value={noteKey} onChange={(e) => setNoteKey(e.target.value)} placeholder="44 digitos" style={{ width: '100%', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '12px' }} />
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Status</label>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ width: '100%', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '12px', backgroundColor: '#fff' }}>
                {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Modelo</label>
              <select value={modeloFilter} onChange={(e) => setModeloFilter(e.target.value as 'all' | '55' | '57')} style={{ width: '100%', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '12px', backgroundColor: '#fff' }}>
                <option value="all">Todos</option>
                <option value="55">NF-e 55</option>
                <option value="57">CT-e 57</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Ambiente</label>
              <select value={envFilter} onChange={(e) => setEnvFilter(e.target.value as 'all' | 'sandbox' | 'production')} style={{ width: '100%', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '12px', backgroundColor: '#fff' }}>
                <option value="all">Todos</option>
                <option value="sandbox">Sandbox</option>
                <option value="production">Produção</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Master-Detail Layout */}
      <div className="reveal-section reveal-delay-3 logs-master-detail" style={{
        display: 'flex',
        flex: 1,
        minHeight: 0,
        overflow: 'hidden',
      }}>
        {/* Left Panel - List */}
        <div className="logs-list-panel" style={{
          width: '520px',
          borderRight: '1px solid #e2e8f0',
          backgroundColor: 'white',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}>
          <div style={{ flex: 1, overflow: 'auto' }}>
            <LogsList
              logs={filteredLogs}
              selectedIds={selectedLogIds}
              onSelectionChange={setSelectedLogIds}
              isLoading={isLogsLoading}
              showTenantColumn={isAdmin}
            />
          </div>
        </div>

        {/* Right Panel - Detail */}
        <div className="logs-detail-panel" style={{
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
