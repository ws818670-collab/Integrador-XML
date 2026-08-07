import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, useCredentials } from '../context';
import {
  fetchConsumptionStats,
  buildMonthKeys,
  buildMonthKeysRange,
  type ConsumptionStatItem,
  type PeriodOption,
  type PresetPeriod,
} from '../services/consumptionService';

const SKELETON_STYLE: React.CSSProperties = {
  backgroundColor: '#e2e8f0',
  borderRadius: '4px',
  animation: 'pulse 1.5s ease-in-out infinite',
};

const PERIOD_OPTIONS: { value: PeriodOption; label: string }[] = [
  { value: '1m', label: 'Último mês' },
  { value: '3m', label: 'Últimos 3 meses' },
  { value: '6m', label: 'Últimos 6 meses' },
  { value: '12m', label: 'Último ano' },
  { value: 'custom', label: 'Período personalizado' },
];

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function monthsAgoFirstDay(n: number): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - n);
  return d.toISOString().slice(0, 10);
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { userProfile } = useAuth();
  const { environment } = useCredentials();

  const [period, setPeriod] = useState<PeriodOption>('3m');
  const [customFrom, setCustomFrom] = useState(() => monthsAgoFirstDay(2));
  const [customTo, setCustomTo] = useState(() => todayStr());
  const [stats, setStats] = useState<ConsumptionStatItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [clientSearch, setClientSearch] = useState('');
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(10);
  const [refreshTick, setRefreshTick] = useState(0);

  const customRangeValid = period !== 'custom' || (customFrom && customTo && customFrom <= customTo);
  const customRangeMonths = period === 'custom' && customRangeValid
    ? buildMonthKeysRange(customFrom, customTo)
    : [];
  const customRangeTooLong = customRangeMonths.length === 12 && period === 'custom' && customRangeValid &&
    (() => {
      const [fy, fm] = customFrom.split('-').map(Number);
      const [ty, tm] = customTo.split('-').map(Number);
      return (ty - fy) * 12 + (tm - fm) >= 12;
    })();

  useEffect(() => {
    if (period === 'custom' && !customRangeValid) return;
    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const months = period === 'custom'
          ? buildMonthKeysRange(customFrom, customTo)
          : buildMonthKeys(period as PresetPeriod);
        const data = await fetchConsumptionStats(months);
        if (!cancelled) {
          setStats(data);
          setLastUpdatedAt(new Date());
        }
      } catch (err) {
        if (!cancelled) {
          setError('Não foi possível carregar as estatísticas de consumo.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [period, customFrom, customTo, refreshTick]);

  const periodLabel = period === 'custom'
    ? (customRangeValid ? `${customFrom} a ${customTo}` : 'personalizado')
    : (PERIOD_OPTIONS.find((o) => o.value === period)?.label ?? '');

  const totals = useMemo(() => {
    return stats.reduce(
      (acc, item) => {
        acc.total += item.totals.total;
        acc.confirmed += item.totals.confirmed;
        acc.failed += item.totals.failed;
        acc.pending += item.totals.pending;
        return acc;
      },
      { total: 0, confirmed: 0, failed: 0, pending: 0 }
    );
  }, [stats]);

  const successRate = totals.total > 0 ? Math.round((totals.confirmed / totals.total) * 100) : 0;
  const errorRate = totals.total > 0 ? Math.round((totals.failed / totals.total) * 100) : 0;

  const visibleStats = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return stats;
    return stats.filter((s) => s.clientName.toLowerCase().includes(q));
  }, [stats, clientSearch]);

  const totalTablePages = useMemo(
    () => (tablePageSize === 0 ? 1 : Math.max(1, Math.ceil(visibleStats.length / tablePageSize))),
    [visibleStats.length, tablePageSize]
  );

  useEffect(() => {
    setTablePage(1);
  }, [clientSearch, period, tablePageSize]);

  useEffect(() => {
    if (tablePage > totalTablePages) setTablePage(totalTablePages);
  }, [tablePage, totalTablePages]);

  const pagedStats = useMemo(() => {
    if (tablePageSize === 0) return visibleStats;
    const start = (tablePage - 1) * tablePageSize;
    return visibleStats.slice(start, start + tablePageSize);
  }, [tablePage, tablePageSize, visibleStats]);

  return (
    <div className="dashboard-shell" style={{ padding: '24px', maxWidth: '1400px', margin: '0 auto' }}>
      <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`}</style>

      <div className="dashboard-hero">
        <h2>Consumo de XMLs</h2>
        <p>
          Uso acumulado por cliente no período selecionado ({environment}).
          {lastUpdatedAt ? ` Atualizado em ${lastUpdatedAt.toLocaleTimeString('pt-BR')}.` : ''}
        </p>
      </div>

      {/* Toolbar */}
      <div className="dashboard-toolbar">
        <label htmlFor="dashboard-period" className="dashboard-toolbar-label">Período:</label>
        <select
          id="dashboard-period"
          className="dashboard-client-select"
          value={period}
          onChange={(e) => setPeriod(e.target.value as PeriodOption)}
        >
          {PERIOD_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>

        {period === 'custom' && (
          <>
            <label htmlFor="custom-from" className="dashboard-toolbar-label">De:</label>
            <input
              id="custom-from"
              type="date"
              className="dashboard-client-select"
              value={customFrom}
              max={customTo || todayStr()}
              onChange={(e) => setCustomFrom(e.target.value)}
            />
            <label htmlFor="custom-to" className="dashboard-toolbar-label">Até:</label>
            <input
              id="custom-to"
              type="date"
              className="dashboard-client-select"
              value={customTo}
              min={customFrom}
              max={todayStr()}
              onChange={(e) => setCustomTo(e.target.value)}
            />
            {!customRangeValid && (
              <span style={{ fontSize: '12px', color: '#dc2626' }}>
                "De" deve ser anterior ou igual a "Até"
              </span>
            )}
            {customRangeTooLong && (
              <span style={{ fontSize: '12px', color: '#92400e' }}>
                Intervalo limitado a 12 meses
              </span>
            )}
            {customRangeValid && !customRangeTooLong && (
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                Dados agregados por mês
              </span>
            )}
          </>
        )}

        <button
          type="button"
          className="dashboard-refresh-btn"
          onClick={() => setRefreshTick((t) => t + 1)}
          disabled={loading || (period === 'custom' && !customRangeValid)}
        >
          {loading ? 'Carregando...' : 'Atualizar'}
        </button>
      </div>

      {/* Erro de carregamento */}
      {error && !loading && (
        <div style={{
          margin: '16px 0',
          padding: '16px',
          borderRadius: '8px',
          backgroundColor: '#fee2e2',
          border: '1px solid #fca5a5',
          color: '#991b1b',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
        }}>
          <span>⚠️ {error}</span>
          <button
            type="button"
            className="dashboard-kpi-link"
            onClick={() => setRefreshTick((t) => t + 1)}
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="dashboard-kpis">
        <article className="dashboard-kpi-card">
          <span>Processados ({periodLabel})</span>
          {loading ? (
            <div style={{ ...SKELETON_STYLE, height: '40px', width: '80px', margin: '8px 0' }} />
          ) : (
            <strong>{totals.total.toLocaleString('pt-BR')}</strong>
          )}
          {loading ? (
            <div style={{ ...SKELETON_STYLE, height: '14px', width: '120px' }} />
          ) : (
            <small className="dashboard-kpi-note">Taxa de sucesso: {successRate}%</small>
          )}
        </article>

        <article className="dashboard-kpi-card">
          <span>Confirmados ({periodLabel})</span>
          {loading ? (
            <div style={{ ...SKELETON_STYLE, height: '40px', width: '80px', margin: '8px 0' }} />
          ) : (
            <strong>{totals.confirmed.toLocaleString('pt-BR')}</strong>
          )}
          {loading ? (
            <div style={{ ...SKELETON_STYLE, height: '14px', width: '80px' }} />
          ) : (
            <small className="dashboard-kpi-note">&nbsp;</small>
          )}
        </article>

        <article className="dashboard-kpi-card">
          <span>Pendentes ({periodLabel})</span>
          {loading ? (
            <div style={{ ...SKELETON_STYLE, height: '40px', width: '80px', margin: '8px 0' }} />
          ) : (
            <strong>{totals.pending.toLocaleString('pt-BR')}</strong>
          )}
          {loading ? (
            <div style={{ ...SKELETON_STYLE, height: '14px', width: '80px' }} />
          ) : (
            <small className="dashboard-kpi-note">&nbsp;</small>
          )}
        </article>

        <article className={`dashboard-kpi-card${totals.failed > 0 && !loading ? ' danger' : ''}`}>
          <span>Erros ({periodLabel})</span>
          {loading ? (
            <div style={{ ...SKELETON_STYLE, height: '40px', width: '80px', margin: '8px 0' }} />
          ) : (
            <strong>{totals.failed.toLocaleString('pt-BR')}</strong>
          )}
          {loading ? (
            <div style={{ ...SKELETON_STYLE, height: '14px', width: '100px' }} />
          ) : (
            <small className="dashboard-kpi-note">Taxa de erro: {errorRate}%</small>
          )}
          {!loading && totals.failed > 0 && (
            <button
              type="button"
              className="dashboard-kpi-link"
              onClick={() => navigate('/logs?status=failed')}
            >
              Ver detalhes
            </button>
          )}
        </article>
      </div>

      {/* Tabela de consumo por cliente */}
      <section className="dashboard-panel dashboard-panel-full">
        <header>
          <h3>Consumo por Cliente</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label htmlFor="client-search" style={{ fontSize: '13px', color: '#64748b' }}>Buscar:</label>
            <input
              id="client-search"
              className="dashboard-text-input"
              type="text"
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
              placeholder="Digite parte do nome"
            />
          </div>
        </header>

        {loading ? (
          <div style={{ padding: '8px 0' }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} style={{ display: 'flex', gap: '12px', padding: '10px 0', borderBottom: '1px solid #f1f5f9' }}>
                <div style={{ ...SKELETON_STYLE, flex: 2, height: '16px' }} />
                <div style={{ ...SKELETON_STYLE, flex: 1, height: '16px' }} />
                <div style={{ ...SKELETON_STYLE, flex: 1, height: '16px' }} />
                <div style={{ ...SKELETON_STYLE, flex: 1, height: '16px' }} />
                <div style={{ ...SKELETON_STYLE, flex: 1, height: '16px' }} />
              </div>
            ))}
          </div>
        ) : !error && visibleStats.length === 0 ? (
          clientSearch.trim() ? (
            <div className="dashboard-empty dashboard-empty-visual" role="status">
              <div className="dashboard-empty-icon" aria-hidden="true">🔎</div>
              <p>Nenhum cliente encontrado para "{clientSearch}".</p>
              <button type="button" className="dashboard-empty-cta" onClick={() => setClientSearch('')}>
                Limpar busca
              </button>
            </div>
          ) : (
            <div className="dashboard-empty dashboard-empty-visual" role="status">
              <div className="dashboard-empty-icon" aria-hidden="true">📦</div>
              <p>Nenhum XML processado no período selecionado.</p>
              <button type="button" className="dashboard-empty-cta" onClick={() => navigate('/upload')}>
                Ir para Upload
              </button>
            </div>
          )
        ) : !error && (
          <>
            <div className="dashboard-table-controls">
              <div className="dashboard-table-pagination">
                <button
                  type="button"
                  className="dashboard-page-btn"
                  onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                  disabled={tablePage <= 1 || tablePageSize === 0}
                >
                  Anterior
                </button>
                <span>Página {tablePageSize === 0 ? 1 : tablePage} de {totalTablePages}</span>
                <button
                  type="button"
                  className="dashboard-page-btn"
                  onClick={() => setTablePage((p) => Math.min(totalTablePages, p + 1))}
                  disabled={tablePageSize === 0 || tablePage >= totalTablePages}
                >
                  Próxima
                </button>
              </div>
              <div className="dashboard-table-size">
                <label htmlFor="dashboard-table-size">Linhas:</label>
                <select
                  id="dashboard-table-size"
                  className="dashboard-client-select"
                  value={tablePageSize}
                  onChange={(e) => setTablePageSize(Number(e.target.value))}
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
                    <th>Processados</th>
                    <th>Confirmados</th>
                    <th>Pendentes</th>
                    <th>Erros</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedStats.map((stat) => (
                    <tr key={stat.tenantId}>
                      <td>
                        <button
                          type="button"
                          className="dashboard-kpi-link"
                          style={{ fontWeight: 600 }}
                          onClick={() => navigate(`/logs?tenantId=${stat.tenantId}`)}
                        >
                          {stat.clientName}
                        </button>
                      </td>
                      <td>{stat.totals.total.toLocaleString('pt-BR')}</td>
                      <td>{stat.totals.confirmed.toLocaleString('pt-BR')}</td>
                      <td>{stat.totals.pending.toLocaleString('pt-BR')}</td>
                      <td>{stat.totals.failed.toLocaleString('pt-BR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {userProfile?.role === 'admin' && (
        <div className="dashboard-footnote">
          Modo admin: indicadores incluem todos os tenants e usuários da base.
        </div>
      )}
    </div>
  );
}
