import { useState, useEffect, useCallback, useRef } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase-config';
import type { FiscalRuleVersion } from '../types/fiscalRules';

interface FiscalRulesSettingsProps {
  tenantId: string;
}

interface CallResult {
  success: boolean;
  versions?: FiscalRuleVersion[];
}

const manageFiscalRulesFn = httpsCallable<unknown, CallResult>(functions, 'manageFiscalRules');

function StatusBadge({ version }: { version: FiscalRuleVersion }) {
  if (version.active) {
    return (
      <span style={{ background: '#dcfce7', color: '#166534', border: '1px solid #86efac', borderRadius: '999px', padding: '2px 10px', fontSize: '11px', fontWeight: 600 }}>
        Ativa
      </span>
    );
  }
  if (version.deprecated) {
    return (
      <span style={{ background: '#f3f4f6', color: '#6b7280', border: '1px solid #d1d5db', borderRadius: '999px', padding: '2px 10px', fontSize: '11px', fontWeight: 600 }}>
        Deprecada
      </span>
    );
  }
  return (
    <span style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '999px', padding: '2px 10px', fontSize: '11px', fontWeight: 600 }}>
      Inativa
    </span>
  );
}

interface RollbackDialog {
  open: boolean;
  model: '55' | '57';
  reason: string;
}

export function FiscalRulesSettings({ tenantId }: FiscalRulesSettingsProps) {
  const [versions55, setVersions55] = useState<FiscalRuleVersion[]>([]);
  const [versions57, setVersions57] = useState<FiscalRuleVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [rollbackDialog, setRollbackDialog] = useState<RollbackDialog | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const loadVersions = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    setError(null);
    try {
      const [r55, r57] = await Promise.all([
        manageFiscalRulesFn({ action: 'list', tenantId, model: '55' }),
        manageFiscalRulesFn({ action: 'list', tenantId, model: '57' }),
      ]);
      setVersions55(r55.data.versions ?? []);
      setVersions57(r57.data.versions ?? []);
    } catch (e: any) {
      setError(e.message ?? 'Erro ao carregar versões');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    loadVersions();
  }, [loadVersions]);

  const handleActivate = async (model: '55' | '57', versionId: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setActionMsg(null);
    try {
      await manageFiscalRulesFn({ action: 'activate', tenantId, model, versionId });
      setActionMsg('✅ Versão ativada com sucesso');
      await loadVersions();
    } catch (e: any) {
      setActionMsg(`❌ ${e.message}`);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleDeprecate = async (model: '55' | '57', versionId: string) => {
    if (!window.confirm('Deprecar esta versão? Ela não poderá ser ativada diretamente pela UI.')) return;
    setBusy(true);
    setActionMsg(null);
    try {
      await manageFiscalRulesFn({ action: 'deprecate', tenantId, model, versionId });
      setActionMsg('✅ Versão deprecada');
      await loadVersions();
    } catch (e: any) {
      setActionMsg(`❌ ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRollback = async () => {
    if (!rollbackDialog || !rollbackDialog.reason.trim()) return;
    setBusy(true);
    setActionMsg(null);
    try {
      await manageFiscalRulesFn({
        action: 'rollback',
        tenantId,
        model: rollbackDialog.model,
        rollbackReason: rollbackDialog.reason.trim(),
      });
      setRollbackDialog(null);
      setActionMsg('✅ Rollback executado');
      await loadVersions();
    } catch (e: any) {
      setActionMsg(`❌ ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  const renderVersionList = (versions: FiscalRuleVersion[], model: '55' | '57', label: string) => (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
        <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#1f2937' }}>{label}</h3>
        <button
          onClick={() => setRollbackDialog({ open: true, model, reason: '' })}
          disabled={busy || !versions.some(v => v.active) || versions.filter(v => !v.deprecated && !v.active).length < 1}
          style={{
            padding: '5px 12px', fontSize: '12px', borderRadius: '6px',
            border: '1px solid #f97316', background: 'white', color: '#f97316',
            cursor: 'pointer', fontWeight: 600,
          }}
        >
          Rollback
        </button>
      </div>

      {versions.length === 0 ? (
        <p style={{ color: '#94a3b8', fontSize: '13px' }}>Nenhuma versão cadastrada.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {versions.map((v) => (
            <div
              key={v.id}
              style={{
                border: v.active ? '1px solid #86efac' : '1px solid #e5e7eb',
                borderRadius: '8px',
                padding: '12px',
                background: v.active ? '#f0fdf4' : 'white',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <StatusBadge version={v} />
                <span style={{ fontFamily: 'monospace', fontSize: '13px', fontWeight: 600 }}>v{v.version}</span>
                <span style={{ fontSize: '11px', color: '#94a3b8', marginLeft: 'auto' }}>
                  aplicada {v.appliedCount}×
                </span>
              </div>
              <div style={{ fontSize: '11px', color: '#6b7280', marginBottom: '8px' }}>
                ID: <span style={{ fontFamily: 'monospace' }}>{v.id.slice(0, 16)}…</span>
                {' · '}{new Date((v.createdAt as any).seconds ? (v.createdAt as any).seconds * 1000 : v.createdAt as any).toLocaleDateString('pt-BR')}
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  onClick={() => handleActivate(model, v.id)}
                  disabled={busy || v.active || v.deprecated}
                  style={{
                    padding: '4px 10px', fontSize: '11px', borderRadius: '5px',
                    border: '1px solid #3f48cc', background: v.active || v.deprecated ? '#f1f5f9' : '#3f48cc',
                    color: v.active || v.deprecated ? '#94a3b8' : 'white', cursor: v.active || v.deprecated ? 'not-allowed' : 'pointer',
                    fontWeight: 600,
                  }}
                >
                  Ativar
                </button>
                <button
                  onClick={() => handleDeprecate(model, v.id)}
                  disabled={busy || v.deprecated}
                  style={{
                    padding: '4px 10px', fontSize: '11px', borderRadius: '5px',
                    border: '1px solid #94a3b8', background: 'white',
                    color: v.deprecated ? '#d1d5db' : '#6b7280', cursor: v.deprecated ? 'not-allowed' : 'pointer',
                    fontWeight: 600,
                  }}
                >
                  Deprecar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (!tenantId) {
    return <p style={{ color: '#94a3b8', fontSize: '13px' }}>Selecione um tenant no seletor acima.</p>;
  }

  return (
    <div>
      <h2 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: 600, color: '#1f2937' }}>
        Regras Fiscais
      </h2>
      <p style={{ margin: '0 0 20px 0', fontSize: '13px', color: '#64748b' }}>
        Gerencie versões de regras de mapeamento fiscal por modelo.
      </p>

      {actionMsg && (
        <div style={{
          padding: '10px 14px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px',
          background: actionMsg.startsWith('✅') ? '#f0fdf4' : '#fef2f2',
          color: actionMsg.startsWith('✅') ? '#166534' : '#991b1b',
          border: `1px solid ${actionMsg.startsWith('✅') ? '#86efac' : '#fca5a5'}`,
        }}>
          {actionMsg}
        </div>
      )}

      {error && (
        <div style={{ padding: '10px 14px', borderRadius: '8px', marginBottom: '16px', background: '#fef2f2', color: '#991b1b', border: '1px solid #fca5a5', fontSize: '13px' }}>
          ❌ {error}
        </div>
      )}

      {loading ? (
        <p style={{ color: '#94a3b8', fontSize: '13px' }}>Carregando versões…</p>
      ) : (
        <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
          {renderVersionList(versions55, '55', 'NF-e Modelo 55')}
          {renderVersionList(versions57, '57', 'CT-e Modelo 57')}
        </div>
      )}

      {/* Dialog de rollback */}
      {rollbackDialog && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => setRollbackDialog(null)}
        >
          <div
            style={{ background: 'white', borderRadius: '12px', padding: '24px', width: '420px', maxWidth: '90vw', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: 600 }}>
              Rollback — {rollbackDialog.model === '55' ? 'NF-e Modelo 55' : 'CT-e Modelo 57'}
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#64748b' }}>
              A versão ativa atual será desativada e a versão anterior não-deprecada será ativada.
            </p>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '13px', marginBottom: '6px' }}>
              Motivo do rollback <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <textarea
              value={rollbackDialog.reason}
              onChange={(e) => setRollbackDialog((d) => d ? { ...d, reason: e.target.value } : null)}
              rows={3}
              placeholder="Descreva o motivo do rollback…"
              style={{ width: '100%', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px', resize: 'vertical', boxSizing: 'border-box' }}
            />
            <div style={{ display: 'flex', gap: '8px', marginTop: '16px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setRollbackDialog(null)}
                style={{ padding: '8px 16px', borderRadius: '6px', border: '1px solid #e5e7eb', background: 'white', fontSize: '13px', cursor: 'pointer' }}
              >
                Cancelar
              </button>
              <button
                onClick={handleRollback}
                disabled={!rollbackDialog.reason.trim() || busy}
                style={{
                  padding: '8px 16px', borderRadius: '6px', border: 'none',
                  background: rollbackDialog.reason.trim() && !busy ? '#ef4444' : '#fca5a5',
                  color: 'white', fontSize: '13px', fontWeight: 600,
                  cursor: rollbackDialog.reason.trim() && !busy ? 'pointer' : 'not-allowed',
                }}
              >
                {busy ? 'Executando…' : 'Confirmar Rollback'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
