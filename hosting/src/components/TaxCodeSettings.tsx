import { useState, useEffect, useCallback, useRef } from 'react';
import { httpsCallable } from 'firebase/functions';
import { collection, getDocs } from 'firebase/firestore';
import { functions, firestore } from '../firebase-config';
import * as XLSX from 'xlsx';

interface TaxCodeOverride {
  originalCode: string;
  customCode: string;
  description?: string;
  updatedAt: { seconds: number } | Date;
  updatedBy: string;
}

interface ParsedOverride {
  originalCode: string;
  customCode: string;
  description?: string;
}

interface TaxCodeSettingsProps {
  tenantId: string;
}

const manageTaxCodeOverridesFn = httpsCallable(functions, 'manageTaxCodeOverrides');

function formatDate(ts: { seconds: number } | Date): string {
  const d = ts instanceof Date ? ts : new Date((ts as { seconds: number }).seconds * 1000);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

async function parseExcelFile(file: File): Promise<ParsedOverride[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const buffer = e.target?.result as ArrayBuffer;
        const wb = XLSX.read(buffer, { type: 'array' });
        const sheetName = wb.SheetNames[0];
        const sheet = wb.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<Record<string, string>>(sheet);
        const overrides = rows
          .filter((r) => r['originalCode'] && r['customCode'])
          .map((r) => ({
            originalCode: String(r['originalCode']).trim(),
            customCode: String(r['customCode']).trim(),
            ...(r['description'] ? { description: String(r['description']).trim() } : {}),
          }));
        if (overrides.length > 1000) {
          reject(new Error(`Arquivo contém ${overrides.length} linhas válidas. Máximo permitido: 1000.`));
          return;
        }
        resolve(overrides);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Erro ao ler arquivo'));
    reader.readAsArrayBuffer(file);
  });
}

export function TaxCodeSettings({ tenantId }: TaxCodeSettingsProps) {
  const [overrides, setOverrides] = useState<TaxCodeOverride[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [editValues, setEditValues] = useState({ customCode: '', description: '' });

  const [importOpen, setImportOpen] = useState(false);
  const [parsedOverrides, setParsedOverrides] = useState<ParsedOverride[] | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [busy, setBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadOverrides = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    setError(null);
    try {
      const snap = await getDocs(collection(firestore, 'tenants', tenantId, 'taxCodeOverrides'));
      const items = snap.docs.map((doc) => doc.data() as TaxCodeOverride);
      items.sort((a, b) => a.originalCode.localeCompare(b.originalCode));
      setOverrides(items);
    } catch (e: any) {
      setError(e.message ?? 'Erro ao carregar overrides');
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    loadOverrides();
  }, [loadOverrides]);

  const startEdit = (item: TaxCodeOverride) => {
    setEditingCode(item.originalCode);
    setEditValues({ customCode: item.customCode, description: item.description ?? '' });
  };

  const handleSaveEdit = async () => {
    if (!editingCode) return;
    setBusy(true);
    setActionMsg(null);
    try {
      await manageTaxCodeOverridesFn({
        action: 'upsert',
        tenantId,
        originalCode: editingCode,
        customCode: editValues.customCode.trim(),
        description: editValues.description.trim() || undefined,
      });
      setActionMsg('✅ Override atualizado');
      setEditingCode(null);
      await loadOverrides();
    } catch (e: any) {
      setActionMsg(`❌ ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (originalCode: string) => {
    if (!window.confirm(`Excluir override "${originalCode}"?`)) return;
    setBusy(true);
    setActionMsg(null);
    try {
      await manageTaxCodeOverridesFn({ action: 'delete', tenantId, originalCode });
      setActionMsg('✅ Override excluído');
      await loadOverrides();
    } catch (e: any) {
      setActionMsg(`❌ ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleFileSelect = async (file: File) => {
    try {
      const parsed = await parseExcelFile(file);
      setParsedOverrides(parsed);
    } catch {
      setActionMsg('❌ Erro ao parsear arquivo Excel. Verifique as colunas: originalCode, customCode, description');
    }
  };

  const handleConfirmImport = async () => {
    if (!parsedOverrides || parsedOverrides.length === 0) return;
    setImportBusy(true);
    setActionMsg(null);
    try {
      const result = await manageTaxCodeOverridesFn({
        action: 'bulk-import',
        tenantId,
        overrides: parsedOverrides,
      });
      const { created, updated, errors } = result.data as { created: number; updated: number; errors: string[] };
      const msg = `✅ ${created} criados · ${updated} atualizados${errors.length > 0 ? ` · ${errors.length} erros` : ''}`;
      setActionMsg(msg);
      setImportOpen(false);
      setParsedOverrides(null);
      await loadOverrides();
    } catch (e: any) {
      setActionMsg(`❌ ${e.message}`);
    } finally {
      setImportBusy(false);
    }
  };

  if (!tenantId) {
    return <p style={{ color: '#94a3b8', fontSize: '13px' }}>Selecione um tenant no seletor acima.</p>;
  }

  const monoStyle: React.CSSProperties = { fontFamily: 'monospace', fontSize: '12px' };
  const thStyle: React.CSSProperties = { padding: '8px 12px', textAlign: 'left', fontSize: '11px', fontWeight: 700, color: '#64748b', borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' };
  const tdStyle: React.CSSProperties = { padding: '8px 12px', fontSize: '13px', borderBottom: '1px solid #f1f5f9', verticalAlign: 'middle' };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <div>
          <h2 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: 600, color: '#1f2937' }}>Tax Code Overrides</h2>
          <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>Substitua códigos fiscais para este tenant.</p>
        </div>
        <button
          onClick={() => { setImportOpen(true); setParsedOverrides(null); }}
          style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#3f48cc', color: 'white', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
        >
          Importar via Excel
        </button>
      </div>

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
        <p style={{ color: '#94a3b8', fontSize: '13px' }}>Carregando…</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8fafc' }}>
                <th style={thStyle}>Código Original</th>
                <th style={thStyle}>Código Customizado</th>
                <th style={thStyle}>Descrição</th>
                <th style={thStyle}>Atualizado em</th>
                <th style={thStyle}>Por</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {overrides.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ ...tdStyle, textAlign: 'center', color: '#94a3b8', padding: '24px' }}>
                    Nenhum override cadastrado.
                  </td>
                </tr>
              ) : overrides.map((item) => (
                <tr key={item.originalCode}>
                  <td style={{ ...tdStyle, ...monoStyle }}>{item.originalCode}</td>
                  <td style={{ ...tdStyle }}>
                    {editingCode === item.originalCode ? (
                      <input
                        value={editValues.customCode}
                        onChange={(e) => setEditValues((v) => ({ ...v, customCode: e.target.value }))}
                        style={{ ...monoStyle, padding: '4px 6px', border: '1px solid #cbd5e1', borderRadius: '4px', width: '120px' }}
                      />
                    ) : (
                      <span style={monoStyle}>{item.customCode}</span>
                    )}
                  </td>
                  <td style={tdStyle}>
                    {editingCode === item.originalCode ? (
                      <input
                        value={editValues.description}
                        onChange={(e) => setEditValues((v) => ({ ...v, description: e.target.value }))}
                        style={{ padding: '4px 6px', border: '1px solid #cbd5e1', borderRadius: '4px', width: '140px', fontSize: '12px' }}
                        placeholder="Descrição…"
                      />
                    ) : (
                      <span style={{ color: '#64748b', fontSize: '12px' }}>{item.description ?? '—'}</span>
                    )}
                  </td>
                  <td style={{ ...tdStyle, color: '#64748b', fontSize: '12px' }}>{formatDate(item.updatedAt)}</td>
                  <td style={{ ...tdStyle, color: '#64748b', fontSize: '11px', fontFamily: 'monospace' }}>{item.updatedBy.slice(0, 12)}</td>
                  <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {editingCode === item.originalCode ? (
                      <>
                        <button
                          onClick={handleSaveEdit}
                          disabled={busy || !editValues.customCode.trim()}
                          style={{ padding: '3px 10px', fontSize: '11px', borderRadius: '4px', border: 'none', background: '#3f48cc', color: 'white', cursor: busy || !editValues.customCode.trim() ? 'not-allowed' : 'pointer', marginRight: '4px', fontWeight: 600 }}
                        >
                          Salvar
                        </button>
                        <button
                          onClick={() => setEditingCode(null)}
                          style={{ padding: '3px 10px', fontSize: '11px', borderRadius: '4px', border: '1px solid #e5e7eb', background: 'white', cursor: 'pointer' }}
                        >
                          Cancelar
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => startEdit(item)}
                          style={{ padding: '3px 10px', fontSize: '11px', borderRadius: '4px', border: '1px solid #cbd5e1', background: 'white', cursor: 'pointer', marginRight: '4px' }}
                        >
                          Editar
                        </button>
                        <button
                          onClick={() => handleDelete(item.originalCode)}
                          disabled={busy}
                          style={{ padding: '3px 10px', fontSize: '11px', borderRadius: '4px', border: '1px solid #fca5a5', background: 'white', color: '#ef4444', cursor: 'pointer' }}
                        >
                          Excluir
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Painel de importação */}
      {importOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => { setImportOpen(false); setParsedOverrides(null); }}
        >
          <div
            style={{ background: 'white', borderRadius: '12px', padding: '24px', width: '500px', maxWidth: '90vw', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: 600 }}>Importar via Excel</h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: '#64748b' }}>
              O arquivo deve ter colunas: <code style={monoStyle}>originalCode</code>, <code style={monoStyle}>customCode</code>, <code style={monoStyle}>description</code> (opcional).
            </p>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={async (e) => {
                e.preventDefault();
                const file = e.dataTransfer.files[0];
                if (file) await handleFileSelect(file);
              }}
              style={{ border: '2px dashed #94a3b8', borderRadius: '8px', padding: '32px', textAlign: 'center', marginBottom: '16px', cursor: 'pointer' }}
              onClick={() => fileInputRef.current?.click()}
            >
              <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>Clique ou arraste um arquivo <strong>.xlsx</strong> aqui</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) await handleFileSelect(file);
                }}
              />
            </div>

            {parsedOverrides !== null && (
              <div style={{ padding: '12px', background: '#f0fdf4', borderRadius: '8px', marginBottom: '16px', fontSize: '13px', color: '#166534', border: '1px solid #86efac' }}>
                {parsedOverrides.length} overrides encontrados
              </div>
            )}

            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => { setImportOpen(false); setParsedOverrides(null); }}
                style={{ padding: '8px 16px', borderRadius: '6px', border: '1px solid #e5e7eb', background: 'white', fontSize: '13px', cursor: 'pointer' }}
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmImport}
                disabled={!parsedOverrides || parsedOverrides.length === 0 || importBusy}
                style={{
                  padding: '8px 16px', borderRadius: '6px', border: 'none',
                  background: parsedOverrides && parsedOverrides.length > 0 && !importBusy ? '#3f48cc' : '#c7d2fe',
                  color: 'white', fontSize: '13px', fontWeight: 600,
                  cursor: parsedOverrides && parsedOverrides.length > 0 && !importBusy ? 'pointer' : 'not-allowed',
                }}
              >
                {importBusy ? 'Importando…' : 'Confirmar Importação'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
