import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, useClients, useCredentials } from '../context';
import { fetchIntegrationLogs, type IntegrationLog } from '../services/xmlService';

// ─── Status config para tenant ativo ──────────────────────────────────────────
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
};

const ORDERED_STATUS_KEYS = ['PENDING', 'PROCESSING', 'SENT', 'confirmed', 'rejected', 'FAILED'] as const;

function normalizeStatus(s: string): string {
  if (s === 'success') return 'confirmed';
  if (s === 'pending') return 'PENDING';
  if (s === 'processing') return 'PROCESSING';
  if (s === 'failed') return 'FAILED';
  return s;
}

function formatRelativeTime(isoString: string): string {
  if (!isoString) return '—';
  const diff = Date.now() - new Date(isoString).getTime();
  if (diff < 60_000) return 'agora mesmo';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}min atrás`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h atrás`;
  return `${Math.floor(diff / 86_400_000)}d atrás`;
}

const SKELETON_STYLE: React.CSSProperties = {
  backgroundColor: '#e2e8f0',
  borderRadius: '4px',
  animation: 'pulse 1.5s ease-in-out infinite',
};

// ─── Seção de Tenant Ativo ────────────────────────────────────────────────────
function TenantStatusSection({
  tenantId,
  tenantName,
}: {
  tenantId: string;
  tenantName: string;
}) {
  const [logs, setLogs] = useState<IntegrationLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchIntegrationLogs(tenantId, { limit: 50 }, true)
      .then(data => { if (!cancelled) { setLogs(data); setLoading(false); } })
      .catch(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [tenantId]);

  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const key of ORDERED_STATUS_KEYS) result[key] = 0;
    for (const log of logs) {
      const normalized = normalizeStatus(log.status);
      const key = ORDERED_STATUS_KEYS.find(k => k === normalized || k.toLowerCase() === normalized.toLowerCase());
      if (key) result[key] = (result[key] || 0) + 1;
    }
    return result;
  }, [logs]);

  const recentLogs = useMemo(() => logs.slice(0, 10), [logs]);

  return (
    <section style={{ marginBottom: '24px' }}>
      <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`}</style>
      <header style={{ marginBottom: '14px', display: 'flex', alignItems: 'baseline', gap: '12px' }}>
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
          Tenant Ativo: {tenantName}
        </h3>
        {loading && (
          <span style={{ fontSize: '12px', color: '#64748b' }}>carregando…</span>
        )}
      </header>

      {/* Contadores de status */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '10px', marginBottom: '20px' }}>
        {ORDERED_STATUS_KEYS.map(key => {
          const cfg = STATUS_CONFIG[key];
          return (
            <article key={key} style={{
              border: `1px solid ${loading ? '#e2e8f0' : cfg.border}`,
              borderRadius: '8px',
              padding: '14px 12px',
              backgroundColor: loading ? '#f8fafc' : cfg.bg,
              textAlign: 'center',
            }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: loading ? '#94a3b8' : cfg.color, marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {cfg.label}
              </div>
              {loading ? (
                <div style={{ ...SKELETON_STYLE, height: '28px', width: '48px', margin: '0 auto' }} />
              ) : (
                <div style={{ fontSize: '24px', fontWeight: 700, color: cfg.color }}>
                  {counts[key] ?? 0}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Integrações recentes */}
      <div style={{
        border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden',
        backgroundColor: '#fff',
      }}>
        <div style={{
          padding: '10px 14px', borderBottom: '1px solid #e2e8f0',
          fontSize: '13px', fontWeight: 600, color: '#374151', backgroundColor: '#f8fafc',
        }}>
          Integrações Recentes
        </div>
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={i} style={{ padding: '12px 14px', borderBottom: i < 4 ? '1px solid #f1f5f9' : 'none', display: 'flex', gap: '12px', alignItems: 'center' }}>
              <div style={{ ...SKELETON_STYLE, width: '72px', height: '20px', borderRadius: '999px' }} />
              <div style={{ ...SKELETON_STYLE, width: '60px', height: '16px' }} />
              <div style={{ ...SKELETON_STYLE, flex: 1, height: '16px' }} />
              <div style={{ ...SKELETON_STYLE, width: '70px', height: '14px' }} />
            </div>
          ))
        ) : recentLogs.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
            Nenhuma integração encontrada
          </div>
        ) : (
          recentLogs.map((log, i) => {
            const cfg = STATUS_CONFIG[log.status] || STATUS_CONFIG['FAILED'];
            const modelLabel = log.modelo === '55' ? 'NF-e 55' : log.modelo === '57' ? 'CT-e 57' : log.modelo;
            return (
              <div key={log.id} style={{
                padding: '10px 14px',
                borderBottom: i < recentLogs.length - 1 ? '1px solid #f1f5f9' : 'none',
                display: 'flex', alignItems: 'center', gap: '12px',
              }}>
                <span style={{
                  padding: '3px 8px', borderRadius: '999px',
                  border: `1px solid ${cfg.border}`, backgroundColor: cfg.bg,
                  color: cfg.color, fontSize: '11px', fontWeight: 700,
                  whiteSpace: 'nowrap',
                }}>
                  {cfg.label}
                </span>
                <span style={{ fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap' }}>
                  {modelLabel}
                </span>
                <span style={{ fontSize: '13px', color: '#1e293b', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {log.fileName}
                </span>
                <span style={{ fontSize: '12px', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                  {formatRelativeTime(log.createdAt)}
                </span>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

type PeriodFilter = 'today' | '7d' | '30d' | 'all';

type ClientSnapshot = {
  clientId: string;
  clientName: string;
  logs: Pick<IntegrationLog, 'status' | 'createdAt'>[];
};

type ClientStats = {
  clientId: string;
  clientName: string;
  total: number;
  success: number;
  pending: number;
  processing: number;
  failed: number;
  previousTotal: number;
};

type StatusChartDatum = {
  key: 'success' | 'pending' | 'failed';
  label: string;
  value: number;
  color: string;
};

function isKnownStatus(status: string): status is IntegrationLog['status'] {
  return status === 'success' || status === 'pending' || status === 'processing' || status === 'failed';
}

function startOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function getPeriodMeta(period: PeriodFilter, now: Date) {
  const endMs = now.getTime();

  if (period === 'today') {
    const start = startOfDay(now).getTime();
    const prevStart = start - 24 * 60 * 60 * 1000;
    const prevEnd = start - 1;
    return {
      startMs: start,
      endMs,
      prevStartMs: prevStart,
      prevEndMs: prevEnd,
      label: 'Hoje',
      scopeLabel: 'hoje',
    };
  }

  if (period === '7d') {
    const start = startOfDay(now).getTime() - 6 * 24 * 60 * 60 * 1000;
    const prevStart = start - 7 * 24 * 60 * 60 * 1000;
    const prevEnd = start - 1;
    return {
      startMs: start,
      endMs,
      prevStartMs: prevStart,
      prevEndMs: prevEnd,
      label: 'Ultimos 7 dias',
      scopeLabel: 'nos ultimos 7 dias',
    };
  }

  if (period === '30d') {
    const start = startOfDay(now).getTime() - 29 * 24 * 60 * 60 * 1000;
    const prevStart = start - 30 * 24 * 60 * 60 * 1000;
    const prevEnd = start - 1;
    return {
      startMs: start,
      endMs,
      prevStartMs: prevStart,
      prevEndMs: prevEnd,
      label: 'Ultimos 30 dias',
      scopeLabel: 'nos ultimos 30 dias',
    };
  }

  return {
    startMs: null,
    endMs,
    prevStartMs: null,
    prevEndMs: null,
    label: 'Todo o periodo',
    scopeLabel: 'em todo o periodo',
  };
}

function inRange(timestamp: number, startMs: number | null, endMs: number) {
  if (!Number.isFinite(timestamp)) return false;
  if (startMs === null) return timestamp <= endMs;
  return timestamp >= startMs && timestamp <= endMs;
}

function buildPieGradient(data: StatusChartDatum[]): string {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0) {
    return 'conic-gradient(#e2e8f0 0deg 360deg)';
  }

  let current = 0;
  const segments: string[] = [];
  data.forEach((item) => {
    if (item.value <= 0) return;
    const start = (current / total) * 360;
    current += item.value;
    const end = (current / total) * 360;
    segments.push(`${item.color} ${start.toFixed(2)}deg ${end.toFixed(2)}deg`);
  });

  return `conic-gradient(${segments.join(', ')})`;
}

/**
 * DashboardPage: Visao executiva com indicadores e resumo operacional.
 */
export function DashboardPage() {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const { clients, selectedClientId } = useClients();
  const { environment } = useCredentials();

  const [clientSnapshots, setClientSnapshots] = useState<ClientSnapshot[]>([]);
  const [statsLoading, setStatsLoading] = useState(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [clientFilterId, setClientFilterId] = useState<string>('all');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('today');
  const [refreshTick, setRefreshTick] = useState(0);
  const [topClientsLimit, setTopClientsLimit] = useState(10);
  const [clientSearch, setClientSearch] = useState('');
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(10);

  useEffect(() => {
    const loadDashboardBase = async () => {
      try {
        setStatsLoading(true);
        const now = new Date();
        const isAllPeriod = periodFilter === 'all';
        const logLimit = isAllPeriod ? 5000 : 1000;

        const [statsResults] = await Promise.all([
          Promise.allSettled(
            clients.map(async (client) => {
              const logs = await fetchIntegrationLogs(
                client.id,
                isAllPeriod ? { limit: logLimit } : { environment, limit: logLimit },
                true
              );
              const snapshot: ClientSnapshot = {
                clientId: client.id,
                clientName: client.name,
                logs: logs.map((log) => ({ status: log.status, createdAt: log.createdAt })),
              };
              return snapshot;
            })
          ),
        ]);

        const parsedSnapshots = statsResults
          .filter((item): item is PromiseFulfilledResult<ClientSnapshot> => item.status === 'fulfilled')
          .map((item) => item.value);

        setClientSnapshots(parsedSnapshots);
        setLastUpdatedAt(now);
      } catch (error) {
        console.error('[DashboardPage] Erro ao carregar indicadores:', error);
      } finally {
        setStatsLoading(false);
      }
    };

    loadDashboardBase();
  }, [clients, environment, periodFilter, refreshTick]);

  useEffect(() => {
    if (selectedClientId) {
      setClientFilterId(selectedClientId);
    }
  }, [selectedClientId]);

  const selectedClientName = clients.find((client) => client.id === selectedClientId)?.name;

  const periodMeta = useMemo(() => getPeriodMeta(periodFilter, new Date()), [periodFilter, refreshTick]);

  const clientStats = useMemo(() => {
    const stats = clientSnapshots.map((snapshot) => {
      const result: ClientStats = {
        clientId: snapshot.clientId,
        clientName: snapshot.clientName,
        total: 0,
        success: 0,
        pending: 0,
        processing: 0,
        failed: 0,
        previousTotal: 0,
      };

      for (const log of snapshot.logs) {
        const ts = new Date(log.createdAt).getTime();
        if (inRange(ts, periodMeta.startMs, periodMeta.endMs) && isKnownStatus(log.status)) {
          result.total += 1;
          result[log.status as 'success' | 'pending' | 'processing' | 'failed'] += 1;
        }

        if (
          periodMeta.prevStartMs !== null &&
          periodMeta.prevEndMs !== null &&
          inRange(ts, periodMeta.prevStartMs, periodMeta.prevEndMs)
        ) {
          result.previousTotal += 1;
        }
      }

      return result;
    });

    return stats.sort((a, b) => b.total - a.total);
  }, [clientSnapshots, periodMeta]);

  const totals = useMemo(() => {
    return clientStats.reduce(
      (acc, item) => {
        acc.total += item.total;
        acc.success += item.success;
        acc.pending += item.pending;
        acc.processing += item.processing;
        acc.failed += item.failed;
        acc.previousTotal += item.previousTotal;
        return acc;
      },
      { total: 0, success: 0, pending: 0, processing: 0, failed: 0, previousTotal: 0 }
    );
  }, [clientStats]);

  const successRate = totals.total > 0 ? Math.round((totals.success / totals.total) * 100) : 0;
  const pendingTotal = totals.pending + totals.processing;
  const totalVsPrevious = totals.total - totals.previousTotal;

  const activeClientStats = useMemo(
    () => clientStats.filter((item) => item.total > 0).sort((a, b) => b.total - a.total),
    [clientStats]
  );

  const formatDelta = (diff: number) => {
    if (periodFilter === 'all') return 'base historica';
    if (diff === 0) return 'igual a ontem';
    return `${diff > 0 ? '+' : ''}${diff} vs periodo anterior`;
  };

  const filteredClientStats = useMemo(() => {
    if (clientFilterId === 'all') return activeClientStats;
    return activeClientStats.filter((item) => item.clientId === clientFilterId);
  }, [activeClientStats, clientFilterId]);

  const visibleClientStats = useMemo(() => {
    const query = clientSearch.trim().toLowerCase();
    if (!query) return filteredClientStats;
    return filteredClientStats.filter((item) => item.clientName.toLowerCase().includes(query));
  }, [clientSearch, filteredClientStats]);

  const chartClientStats = useMemo(() => {
    if (visibleClientStats.length <= topClientsLimit) return visibleClientStats;

    const topItems = visibleClientStats.slice(0, topClientsLimit);
    const remaining = visibleClientStats.slice(topClientsLimit);

    const others: ClientStats = {
      clientId: '__others__',
      clientName: `Outros (${remaining.length})`,
      total: 0,
      success: 0,
      pending: 0,
      processing: 0,
      failed: 0,
      previousTotal: 0,
    };

    remaining.forEach((item) => {
      others.total += item.total;
      others.success += item.success;
      others.pending += item.pending;
      others.processing += item.processing;
      others.failed += item.failed;
      others.previousTotal += item.previousTotal;
    });

    return [...topItems, others];
  }, [topClientsLimit, visibleClientStats]);

  const filteredTotals = useMemo(() => {
    return filteredClientStats.reduce(
      (acc, item) => {
        acc.total += item.total;
        acc.success += item.success;
        acc.pending += item.pending + item.processing;
        acc.failed += item.failed;
        return acc;
      },
      { total: 0, success: 0, pending: 0, failed: 0 }
    );
  }, [filteredClientStats]);

  const filteredClientName =
    clientFilterId === 'all'
      ? 'Todos os clientes'
      : clients.find((client) => client.id === clientFilterId)?.name || 'Cliente nao encontrado';

  useEffect(() => {
    setTablePage(1);
  }, [clientSearch, clientFilterId, periodFilter, tablePageSize]);

  const totalTablePages = useMemo(() => {
    if (tablePageSize === 0) return 1;
    return Math.max(1, Math.ceil(visibleClientStats.length / tablePageSize));
  }, [tablePageSize, visibleClientStats.length]);

  useEffect(() => {
    if (tablePage > totalTablePages) {
      setTablePage(totalTablePages);
    }
  }, [tablePage, totalTablePages]);

  const pagedClientStats = useMemo(() => {
    if (tablePageSize === 0) return visibleClientStats;
    const start = (tablePage - 1) * tablePageSize;
    return visibleClientStats.slice(start, start + tablePageSize);
  }, [tablePage, tablePageSize, visibleClientStats]);

  const getPercent = (value: number, total: number) => {
    if (total === 0) return 0;
    return Math.round((value / total) * 100);
  };

  const overallStatusData = useMemo<StatusChartDatum[]>(() => {
    return [
      { key: 'success', label: 'Sucesso', value: totals.success, color: '#22c55e' },
      { key: 'pending', label: 'Pendentes', value: pendingTotal, color: '#f59e0b' },
      { key: 'failed', label: 'Erros', value: totals.failed, color: '#ef4444' },
    ];
  }, [pendingTotal, totals.failed, totals.success]);

  const filteredStatusData = useMemo<StatusChartDatum[]>(() => {
    return [
      { key: 'success', label: 'Sucesso', value: filteredTotals.success, color: '#22c55e' },
      { key: 'pending', label: 'Pendentes', value: filteredTotals.pending, color: '#f59e0b' },
      { key: 'failed', label: 'Erros', value: filteredTotals.failed, color: '#ef4444' },
    ];
  }, [filteredTotals.failed, filteredTotals.pending, filteredTotals.success]);

  const overallMax = Math.max(...overallStatusData.map((item) => item.value), 1);
  const filteredMax = Math.max(...filteredStatusData.map((item) => item.value), 1);
  const overallPie = buildPieGradient(overallStatusData);
  const filteredPie = buildPieGradient(filteredStatusData);

  const openFailedLogs = () => {
    navigate(`/logs?status=failed&period=${periodFilter}`);
  };

  const openIntegrationFlow = () => {
    navigate('/?view=integration');
  };

  return (
    <div className="dashboard-shell" style={{ padding: '24px', maxWidth: '1400px', margin: '0 auto' }}>
      <div className="dashboard-hero">
        <h2>Dashboard Operacional</h2>
        <p>
          Analise operacional do processamento fiscal ({environment}) {periodMeta.scopeLabel}.
          {selectedClientName ? ` Cliente selecionado: ${selectedClientName}.` : ' Selecione um cliente para refinar sua analise.'}
          {lastUpdatedAt ? ` Atualizado em ${lastUpdatedAt.toLocaleTimeString('pt-BR')}.` : ''}
        </p>
      </div>

      {selectedClientId && (
        <TenantStatusSection
          tenantId={selectedClientId}
          tenantName={selectedClientName ?? selectedClientId}
        />
      )}

      <div className="dashboard-toolbar">
        <label htmlFor="dashboard-period" className="dashboard-toolbar-label">Periodo:</label>
        <select
          id="dashboard-period"
          className="dashboard-client-select"
          value={periodFilter}
          onChange={(event) => setPeriodFilter(event.target.value as PeriodFilter)}
        >
          <option value="today">Hoje</option>
          <option value="7d">Ultimos 7 dias</option>
          <option value="30d">Ultimos 30 dias</option>
          <option value="all">Todo o periodo</option>
        </select>
        <button
          type="button"
          className="dashboard-refresh-btn"
          onClick={() => setRefreshTick((prev) => prev + 1)}
          disabled={statsLoading}
        >
          {statsLoading ? 'Atualizando...' : 'Atualizar dados'}
        </button>
      </div>

      <div className="dashboard-toolbar dashboard-toolbar-secondary">
        <label htmlFor="dashboard-top-clients" className="dashboard-toolbar-label">Clientes no grafico:</label>
        <select
          id="dashboard-top-clients"
          className="dashboard-client-select"
          value={topClientsLimit}
          onChange={(event) => setTopClientsLimit(Number(event.target.value))}
        >
          <option value={5}>Top 5</option>
          <option value={10}>Top 10</option>
          <option value={20}>Top 20</option>
        </select>

        <label htmlFor="dashboard-client-search" className="dashboard-toolbar-label">Buscar cliente:</label>
        <input
          id="dashboard-client-search"
          className="dashboard-text-input"
          type="text"
          value={clientSearch}
          onChange={(event) => setClientSearch(event.target.value)}
          placeholder="Digite parte do nome"
        />
      </div>

      <div className="dashboard-kpis">
        <article className="dashboard-kpi-card">
          <span>Processados ({periodMeta.label})</span>
          <strong>{totals.total}</strong>
          <small className="dashboard-kpi-note">{formatDelta(totalVsPrevious)}</small>
        </article>
        <article className="dashboard-kpi-card">
          <span>Sucesso ({periodMeta.label})</span>
          <strong>{totals.success}</strong>
          <small className="dashboard-kpi-note">Taxa de sucesso: {successRate}%</small>
        </article>
        <article className="dashboard-kpi-card">
          <span>Pendentes ({periodMeta.label})</span>
          <strong>{pendingTotal}</strong>
          <small className="dashboard-kpi-note">{totals.processing} em processamento</small>
        </article>
        <article className="dashboard-kpi-card danger">
          <span>Erro ({periodMeta.label})</span>
          <strong>{totals.failed}</strong>
          <small className="dashboard-kpi-note">Taxa de erro: {totals.total > 0 ? Math.round((totals.failed / totals.total) * 100) : 0}%</small>
          {totals.failed > 0 && (
            <button type="button" className="dashboard-kpi-link" onClick={openFailedLogs}>
              Ver detalhes
            </button>
          )}
        </article>
      </div>

      <div className="dashboard-grid">
        <section className="dashboard-panel dashboard-panel-full">
          <header>
            <h3>Consumo por Cliente</h3>
            <small>{statsLoading ? 'Atualizando indicadores...' : `${chartClientStats.length} item(ns) exibido(s) de ${visibleClientStats.length} cliente(s)`}</small>
          </header>

          {chartClientStats.length === 0 ? (
            <div className="dashboard-empty dashboard-empty-visual" role="status">
              <div className="dashboard-empty-icon" aria-hidden="true">📊</div>
              <p>Ainda nao ha dados de processamento no periodo para compor os graficos por cliente.</p>
              <button type="button" className="dashboard-empty-cta" onClick={openIntegrationFlow}>
                Ir para Integracao
              </button>
            </div>
          ) : (
            <div className="client-bars-list">
              {chartClientStats.map((stat) => {
                const maxTotal = Math.max(chartClientStats[0]?.total || 1, 1);
                const width = Math.max((stat.total / maxTotal) * 100, 3);

                return (
                  <div key={stat.clientId} className="client-bar-row">
                    <div className="client-bar-head">
                      <span>{stat.clientName}</span>
                      <strong>{stat.total}</strong>
                    </div>
                    <div className="client-bar-track">
                      <div className="client-bar-fill" style={{ width: `${width}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section className="dashboard-panel dashboard-panel-full">
        <header>
          <h3>Graficos Operacionais</h3>
          <small>Visao geral e filtro por cliente no periodo</small>
        </header>

        <div className="dashboard-compare-grid">
          <article className="dashboard-compare-card">
            <h4>Visao Geral ({periodMeta.label})</h4>
            <div className="chart-layout">
              {totals.total === 0 ? (
                <div className="dashboard-empty dashboard-empty-visual dashboard-empty-chart">
                  <div className="dashboard-empty-icon" aria-hidden="true">🧭</div>
                  <p>Sem indicadores no periodo selecionado.</p>
                  <button type="button" className="dashboard-empty-cta" onClick={() => setPeriodFilter('7d')}>
                    Ver ultimos 7 dias
                  </button>
                </div>
              ) : (
                <>
                  <div className="status-bar-chart">
                    {overallStatusData.map((item) => (
                      <div className="status-bar-item" key={`overall-${item.key}`}>
                        <span className="status-bar-value">{item.value}</span>
                        <div className="status-bar-track-vertical">
                          <div
                            className={`status-bar-fill ${item.key}`}
                            style={{ height: `${Math.max((item.value / overallMax) * 100, item.value > 0 ? 8 : 0)}%` }}
                          />
                        </div>
                        <span className="status-bar-label">{item.label}</span>
                      </div>
                    ))}
                  </div>

                  <div className="status-pie-wrap">
                    <div className="status-pie" style={{ background: overallPie }}>
                      <span>{totals.total}</span>
                    </div>
                    <div className="status-pie-caption">Total no periodo</div>
                    <div className="status-pie-legend">
                      {overallStatusData.map((item) => (
                        <div key={`overall-legend-${item.key}`} className="status-pie-legend-item">
                          <span className={`legend-dot ${item.key}`} />
                          <span>{item.label}: {item.value} ({getPercent(item.value, totals.total)}%)</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </article>

          <article className="dashboard-compare-card">
            <div className="dashboard-filter-row">
              <h4>Filtrado por Cliente ({periodMeta.label})</h4>
              <select
                className="dashboard-client-select"
                value={clientFilterId}
                onChange={(event) => setClientFilterId(event.target.value)}
              >
                <option value="all">Todos os clientes</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="dashboard-filter-title">{filteredClientName}</div>

            <div className="chart-layout">
              {filteredTotals.total === 0 ? (
                <div className="dashboard-empty dashboard-empty-visual dashboard-empty-chart">
                  <div className="dashboard-empty-icon" aria-hidden="true">🔎</div>
                  <p>Nenhum dado para o cliente/filtro selecionado.</p>
                  <button type="button" className="dashboard-empty-cta" onClick={() => setClientFilterId('all')}>
                    Exibir todos os clientes
                  </button>
                </div>
              ) : (
                <>
                  <div className="status-bar-chart">
                    {filteredStatusData.map((item) => (
                      <div className="status-bar-item" key={`filtered-${item.key}`}>
                        <span className="status-bar-value">{item.value}</span>
                        <div className="status-bar-track-vertical">
                          <div
                            className={`status-bar-fill ${item.key}`}
                            style={{ height: `${Math.max((item.value / filteredMax) * 100, item.value > 0 ? 8 : 0)}%` }}
                          />
                        </div>
                        <span className="status-bar-label">{item.label}</span>
                      </div>
                    ))}
                  </div>

                  <div className="status-pie-wrap">
                    <div className="status-pie" style={{ background: filteredPie }}>
                      <span>{filteredTotals.total}</span>
                    </div>
                    <div className="status-pie-caption">Total filtrado</div>
                    <div className="status-pie-legend">
                      {filteredStatusData.map((item) => (
                        <div key={`filtered-legend-${item.key}`} className="status-pie-legend-item">
                          <span className={`legend-dot ${item.key}`} />
                          <span>{item.label}: {item.value} ({getPercent(item.value, filteredTotals.total)}%)</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </article>
        </div>
      </section>

      <section className="dashboard-panel dashboard-panel-full">
        <header>
          <h3>Estatisticas por Cliente</h3>
          <small>Resumo do periodo sem detalhamento de logs ({visibleClientStats.length} cliente(s))</small>
        </header>

        {visibleClientStats.length === 0 ? (
          <div className="dashboard-empty dashboard-empty-visual" role="status">
            <div className="dashboard-empty-icon" aria-hidden="true">📁</div>
            <p>Nenhum documento processado no periodo.</p>
            <button type="button" className="dashboard-empty-cta" onClick={openIntegrationFlow}>
              Enviar XML agora
            </button>
          </div>
        ) : (
          <>
          <div className="dashboard-table-controls">
            <div className="dashboard-table-pagination">
              <button
                type="button"
                className="dashboard-page-btn"
                onClick={() => setTablePage((prev) => Math.max(1, prev - 1))}
                disabled={tablePage <= 1 || tablePageSize === 0}
              >
                Anterior
              </button>
              <span>Pagina {tablePageSize === 0 ? 1 : tablePage} de {totalTablePages}</span>
              <button
                type="button"
                className="dashboard-page-btn"
                onClick={() => setTablePage((prev) => Math.min(totalTablePages, prev + 1))}
                disabled={tablePageSize === 0 || tablePage >= totalTablePages}
              >
                Proxima
              </button>
            </div>

            <div className="dashboard-table-size">
              <label htmlFor="dashboard-table-size">Linhas:</label>
              <select
                id="dashboard-table-size"
                className="dashboard-client-select"
                value={tablePageSize}
                onChange={(event) => setTablePageSize(Number(event.target.value))}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={0}>Todas</option>
              </select>
            </div>
          </div>

          <div className="dashboard-table-wrap">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Processados ({periodMeta.label})</th>
                  <th>Sucesso</th>
                  <th>Pendentes</th>
                  <th>Erro</th>
                  <th>Taxa sucesso</th>
                  <th>Comparativo</th>
                </tr>
              </thead>
              <tbody>
                {pagedClientStats.map((stat) => {
                  const pending = stat.pending + stat.processing;
                  const successRate = stat.total > 0 ? Math.round((stat.success / stat.total) * 100) : 0;
                  const delta = stat.total - stat.previousTotal;

                  return (
                  <tr key={`${stat.clientId}-table`}>
                    <td>{stat.clientName}</td>
                    <td>{stat.total}</td>
                    <td>{stat.success}</td>
                    <td>{pending}</td>
                    <td>{stat.failed}</td>
                    <td>{successRate}%</td>
                    <td className={delta > 0 ? 'delta-up' : delta < 0 ? 'delta-down' : 'delta-neutral'}>{formatDelta(delta)}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {userProfile?.role === 'admin' && (
        <div className="dashboard-footnote">
          Modo admin: indicadores incluem todos os tenants e usuarios da base.
        </div>
      )}
    </div>
  );
}
