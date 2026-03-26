import { useNavigate } from 'react-router-dom';
import { LogsList } from '../components/LogsList';
import { LogDetail } from '../components/LogDetail';
import { useLogs, useClients } from '../context';
import { useMemo, useState } from 'react';
import { deleteIntegrationLogs, type IntegrationLog } from '../services/xmlService';

/**
 * LogsPage: Página de histórico com layout Master-Detail
 * Deep link: /logs
 * Lado esquerdo: lista de integrações
 * Lado direito: detalhes do log selecionado
 */
export function LogsPage() {
  const navigate = useNavigate();
  const { refreshLogs, integrationLogs } = useLogs();
  const { clients, selectedClientId } = useClients();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [executionDay, setExecutionDay] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [noteNumber, setNoteNumber] = useState('');
  const [noteKey, setNoteKey] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'failed' | 'pending' | 'processing'>('all');
  const [selectedLogIds, setSelectedLogIds] = useState<Set<string>>(new Set());
  const [isDeletingLogs, setIsDeletingLogs] = useState(false);
  const selectedClientName = clients.find((client) => client.id === selectedClientId)?.name;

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

  const extractNoteNumber = (log: IntegrationLog): string => {
    const fromJson = findStringByKeys(log.jsonData, [
      'nNF',
      'nCT',
      'numeroNota',
      'numero',
      'invoiceNumber',
    ]);

    if (fromJson) return fromJson.replace(/\D/g, '');

    const byName = [log.fileName, log.jsonFileName, log.responseFileName]
      .filter(Boolean)
      .join(' ')
      .match(/(?:nota|nfe|nf|numero|num)[^\d]{0,4}(\d{1,12})/i);

    return byName?.[1] || '';
  };

  const filteredLogs = useMemo(() => {
    return (integrationLogs || []).filter((log) => {
      const createdAt = new Date(log.createdAt);

      if (executionDay) {
        if (toLocalDateStr(createdAt) !== executionDay) return false;
      }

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

      if (statusFilter !== 'all' && log.status !== statusFilter) {
        return false;
      }

      return true;
    });
  }, [integrationLogs, executionDay, periodStart, periodEnd, noteNumber, noteKey, statusFilter]);

  const clearFilters = () => {
    setExecutionDay('');
    setPeriodStart('');
    setPeriodEnd('');
    setNoteNumber('');
    setNoteKey('');
    setStatusFilter('all');
  };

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

        {selectedLogIds.size > 0 && (
          <button
            onClick={handleDeleteSelected}
            disabled={isDeletingLogs}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              backgroundColor: isDeletingLogs ? '#9ca3af' : '#dc2626',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: isDeletingLogs ? 'not-allowed' : 'pointer',
              opacity: isDeletingLogs ? 0.7 : 1,
              transition: 'background-color 0.2s',
            }}
          >
            🗑️ {isDeletingLogs ? 'Apagando...' : `Apagar (${selectedLogIds.size})`}
          </button>
        )}
      </div>

      {/* Filtros */}
      <div style={{
        padding: '12px 20px',
        borderBottom: '1px solid #e2e8f0',
        backgroundColor: '#f8fafc',
        display: 'grid',
        gridTemplateColumns: 'repeat(7, minmax(120px, 1fr))',
        gap: '10px',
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
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | 'success' | 'failed' | 'pending' | 'processing')} style={{ width: '100%', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '12px', backgroundColor: '#fff' }}>
            <option value="all">Todos</option>
            <option value="success">Sucesso</option>
            <option value="failed">Falha</option>
            <option value="pending">Pendente</option>
            <option value="processing">Processando</option>
          </select>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', justifyContent: 'flex-end' }}>
          <button type="button" onClick={clearFilters} style={{ padding: '8px 10px', border: '1px solid #cbd5e1', backgroundColor: 'white', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}>
            Limpar
          </button>
          <span style={{ fontSize: '12px', color: '#334155', fontWeight: 600 }}>
            {filteredLogs.length} resultado(s)
          </span>
        </div>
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
            />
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
