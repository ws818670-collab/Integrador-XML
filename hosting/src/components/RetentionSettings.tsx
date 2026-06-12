import { useState, useEffect, useCallback } from 'react';
import { httpsCallable } from 'firebase/functions';
import { doc, getDoc } from 'firebase/firestore';
import { functions, firestore } from '../firebase-config';

interface RetentionSettingsProps {
  tenantId: string;
}

const setRetentionPolicyFn = httpsCallable(functions, 'setRetentionPolicy');
const triggerManualCleanupFn = httpsCallable(functions, 'triggerManualCleanup');

export function RetentionSettings({ tenantId }: RetentionSettingsProps) {
  const [retentionDays, setRetentionDays] = useState(90);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [cleanupOpen, setCleanupOpen] = useState(false);

  const loadSettings = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    try {
      const snap = await getDoc(doc(firestore, 'tenants', tenantId, 'config', 'settings'));
      if (snap.exists()) {
        const d = snap.data()?.retentionDays;
        if (typeof d === 'number' && d > 0) setRetentionDays(d);
      }
    } catch {
      // silencia — mantém default 90
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async () => {
    if (!tenantId) return;
    setBusy(true);
    setMsg(null);
    try {
      await setRetentionPolicyFn({ tenantId, retentionDays });
      setMsg('✅ Política de retenção atualizada com sucesso.');
    } catch (e: any) {
      setMsg(`❌ ${e.message ?? 'Erro ao salvar'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCleanup = async () => {
    if (!tenantId) return;
    setBusy(true);
    setMsg(null);
    try {
      const result = await triggerManualCleanupFn({ tenantId });
      const { deletedCount } = result.data as { deletedCount: number };
      setMsg(
        deletedCount === 0
          ? '✅ Nenhum dado expirado encontrado.'
          : `✅ Limpeza concluída. ${deletedCount} documentos removidos.`
      );
      setCleanupOpen(false);
    } catch (e: any) {
      setMsg(`❌ ${e.message ?? 'Erro ao executar limpeza'}`);
    } finally {
      setBusy(false);
    }
  };

  if (!tenantId) {
    return <p style={{ color: '#94a3b8', fontSize: '13px' }}>Selecione um tenant no seletor acima.</p>;
  }

  return (
    <div style={{ maxWidth: '560px' }}>
      <h2 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: 600, color: '#1f2937' }}>Retenção de Dados</h2>
      <p style={{ margin: '0 0 24px 0', fontSize: '13px', color: '#64748b' }}>
        Configure por quanto tempo os dados de integração são mantidos antes de expirar.
      </p>

      {msg && (
        <div style={{
          padding: '10px 14px', borderRadius: '8px', marginBottom: '20px', fontSize: '13px',
          background: msg.startsWith('✅') ? '#f0fdf4' : '#fef2f2',
          color: msg.startsWith('✅') ? '#166534' : '#991b1b',
          border: `1px solid ${msg.startsWith('✅') ? '#86efac' : '#fca5a5'}`,
        }}>
          {msg}
        </div>
      )}

      <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '20px', marginBottom: '20px', border: '1px solid #e2e8f0' }}>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '8px' }}>
          Dias de Retenção
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <input
            type="number"
            min={1}
            max={3650}
            value={retentionDays}
            onChange={(e) => setRetentionDays(Number(e.target.value))}
            disabled={loading || busy}
            style={{ width: '100px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px', fontWeight: 600 }}
          />
          <span style={{ fontSize: '13px', color: '#64748b' }}>dias</span>
        </div>
        <p style={{ margin: '10px 0 0 0', fontSize: '12px', color: '#94a3b8' }}>
          Dados expiram após {retentionDays} dias. Próxima limpeza automática: pelo Firestore TTL.
        </p>
      </div>

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <button
          onClick={handleSave}
          disabled={busy || loading || retentionDays < 1 || retentionDays > 3650}
          style={{
            padding: '9px 20px', borderRadius: '8px', border: 'none',
            background: busy || loading ? '#c7d2fe' : '#3f48cc',
            color: 'white', fontSize: '13px', fontWeight: 600,
            cursor: busy || loading ? 'not-allowed' : 'pointer',
          }}
        >
          {busy ? 'Salvando…' : 'Salvar'}
        </button>

        <button
          onClick={() => setCleanupOpen(true)}
          disabled={busy || loading}
          style={{
            padding: '9px 20px', borderRadius: '8px', border: '1px solid #fca5a5',
            background: 'white', color: '#dc2626', fontSize: '13px', fontWeight: 600,
            cursor: busy || loading ? 'not-allowed' : 'pointer',
          }}
        >
          Executar Limpeza Manual
        </button>
      </div>

      {cleanupOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => { if (!busy) setCleanupOpen(false); }}
        >
          <div
            style={{ background: 'white', borderRadius: '12px', padding: '24px', width: '480px', maxWidth: '90vw', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: 700, color: '#991b1b' }}>⚠️ Confirmar Limpeza Manual</h3>
            <p style={{ margin: '0 0 20px 0', fontSize: '13px', color: '#374151', lineHeight: '1.5' }}>
              Todos os dados expirados do tenant serão removidos permanentemente. Esta ação não pode ser desfeita.
            </p>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setCleanupOpen(false)}
                disabled={busy}
                style={{ padding: '8px 16px', borderRadius: '6px', border: '1px solid #e5e7eb', background: 'white', fontSize: '13px', cursor: 'pointer' }}
              >
                Cancelar
              </button>
              <button
                onClick={handleCleanup}
                disabled={busy}
                style={{
                  padding: '8px 20px', borderRadius: '6px', border: 'none',
                  background: busy ? '#fca5a5' : '#dc2626',
                  color: 'white', fontSize: '13px', fontWeight: 600,
                  cursor: busy ? 'not-allowed' : 'pointer',
                }}
              >
                {busy ? 'Limpando…' : 'Confirmar Limpeza'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
