import React from 'react';
import { useNavigate } from 'react-router-dom';
import { XMLUploadPanel } from '../components/XMLUploadPanel';
import { useClients, useCredentials, useUI } from '../context';
import { uploadAndProcessXML } from '../services/xmlService';

export function UploadPage() {
  const navigate = useNavigate();
  const { selectedClientId, clients } = useClients();
  const { environment, validated: credentialsValid } = useCredentials();
  const { showToast } = useUI();

  const [selectedModelo, setSelectedModelo] = React.useState<'55' | '57'>('55');
  const [cteOperacao, setCteOperacao] = React.useState<0 | 1 | null>(null);
  const [validFiles, setValidFiles] = React.useState<File[]>([]);
  const [fileErrors, setFileErrors] = React.useState<Record<string, string>>({});
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [progressText, setProgressText] = React.useState('');
  const [panelResetKey, setPanelResetKey] = React.useState(0);

  const cancelledRef = React.useRef(false);

  const selectedClient = clients.find(c => c.id === selectedClientId);
  const enabledModels = selectedClient?.enabledModels || ['55', '57'];
  const validCount = validFiles.length;
  const canProcess = Boolean(selectedClientId) && Boolean(credentialsValid) && validCount > 0 &&
    (selectedModelo === '55' || (selectedModelo === '57' && cteOperacao !== null));

  const handleValidationChange = (files: File[], _invalidCount: number) => {
    setValidFiles(files);
  };

  const handleFilesSelected = (_files: File[]) => {
    // Arquivos capturados via onValidationChange — aqui só resetamos erros inline
    setFileErrors({});
  };

  const handleProcess = async () => {
    if (!selectedClientId || !credentialsValid || validCount === 0) return;

    cancelledRef.current = false;
    setIsProcessing(true);
    setFileErrors({});

    const BATCH_SIZE = 10;
    let done = 0;
    const rejectedFiles: string[] = [];
    const files = validFiles.slice();

    try {
      for (let i = 0; i < files.length; i += BATCH_SIZE) {
        if (cancelledRef.current) break;

        const batch = files.slice(i, i + BATCH_SIZE);
        setProgressText(`Processando ${Math.min(i + BATCH_SIZE, files.length)} de ${files.length}…`);

        await Promise.all(
          batch.map(async (file) => {
            try {
              await uploadAndProcessXML({
                file,
                modelo: selectedModelo,
                tenantId: selectedClientId,
                environment,
                operacao: selectedModelo === '57' && cteOperacao !== null ? cteOperacao : undefined,
              });
              done++;
            } catch (err: any) {
              const msg = err?.message || 'Erro desconhecido';
              rejectedFiles.push(file.name);
              setFileErrors(prev => ({ ...prev, [file.name]: msg }));
            }
          })
        );
      }

      if (rejectedFiles.length > 0) {
        showToast(`${rejectedFiles.length} arquivo(s) rejeitado(s)`, 'error');
      }

      if (!cancelledRef.current) {
        navigate('/logs');
      }
    } finally {
      setIsProcessing(false);
      setProgressText('');
      cancelledRef.current = false;
    }
  };

  const handleCancel = () => {
    cancelledRef.current = true;
  };

  const envLabel = environment === 'production' ? 'PRODUÇÃO' : 'SANDBOX';
  const envColor = environment === 'production' ? '#dc2626' : '#0369a1';
  const envBg = environment === 'production' ? '#fef2f2' : '#e0f2fe';
  const envBorder = environment === 'production' ? '#fca5a5' : '#7dd3fc';

  return (
    <div style={{ padding: 'var(--density-card-padding)', maxWidth: '800px', margin: '0 auto' }}>

      {/* Overlay de progresso */}
      {isProcessing && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9998,
          backgroundColor: 'rgba(0,0,0,0.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            backgroundColor: 'var(--color-card-background, #fff)',
            borderRadius: '10px', padding: '32px 40px', textAlign: 'center',
            boxShadow: '0 20px 60px rgba(0,0,0,0.25)', minWidth: '320px',
          }}>
            <div style={{
              width: '36px', height: '36px',
              border: '3px solid #e2e8f0', borderTopColor: '#3b82f6',
              borderRadius: '50%', animation: 'spin 0.8s linear infinite',
              margin: '0 auto 16px',
            }} />
            <p style={{ margin: '0 0 20px', fontSize: '16px', fontWeight: 600, color: '#0f172a' }}>
              {progressText || 'Processando…'}
            </p>
            <button
              className="btn btn-secondary"
              onClick={handleCancel}
              style={{ fontSize: '13px' }}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Título + badge de ambiente */}
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ margin: '0 0 10px', fontSize: '22px', fontWeight: 700, color: '#0f172a' }}>
          Upload de XMLs Fiscais
        </h1>
        <span style={{
          display: 'inline-block',
          padding: '4px 12px',
          borderRadius: '999px',
          border: `1px solid ${envBorder}`,
          backgroundColor: envBg,
          color: envColor,
          fontSize: '12px',
          fontWeight: 700,
          letterSpacing: '0.06em',
        }}>
          {envLabel}
        </span>
      </div>

      {/* Seletor de modelo */}
      <div className="card" style={{ marginBottom: '16px', padding: 'var(--density-card-padding)' }}>
        <h3 style={{ margin: '0 0 14px', fontSize: '14px', fontWeight: 600, color: '#0f172a' }}>
          Modelo e Operação
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
          {(['55', '57'] as const).map(m => (
            <button
              key={m}
              onClick={() => { setSelectedModelo(m); if (m === '57' && cteOperacao === null) setCteOperacao(0); }}
              disabled={!enabledModels.includes(m)}
              style={{
                padding: '12px',
                borderRadius: '6px',
                border: selectedModelo === m ? '2px solid #3b82f6' : '1px solid #e5e7eb',
                backgroundColor: selectedModelo === m ? '#dbeafe' : !enabledModels.includes(m) ? '#f3f4f6' : '#fff',
                cursor: enabledModels.includes(m) ? 'pointer' : 'not-allowed',
                opacity: enabledModels.includes(m) ? 1 : 0.6,
                fontSize: '13px', fontWeight: 500,
                color: selectedModelo === m ? '#1e40af' : !enabledModels.includes(m) ? '#9ca3af' : '#374151',
              }}
            >
              {m === '55' ? '📄 NF-e Modelo 55' : '🚚 CT-e Modelo 57'}
              {!enabledModels.includes(m) && <div style={{ fontSize: '11px', marginTop: '4px', opacity: 0.7 }}>(Desabilitado)</div>}
            </button>
          ))}
        </div>

        {selectedModelo === '57' && (
          <div>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 500, marginBottom: '8px', color: '#374151' }}>
              Operação CTe
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              {([0, 1] as const).map(op => (
                <button
                  key={op}
                  onClick={() => setCteOperacao(op)}
                  style={{
                    padding: '10px', borderRadius: '6px',
                    border: cteOperacao === op ? '2px solid #10b981' : '1px solid #e5e7eb',
                    backgroundColor: cteOperacao === op ? '#d1fae5' : '#fff',
                    cursor: 'pointer', fontSize: '13px', fontWeight: 500,
                    color: cteOperacao === op ? '#047857' : '#374151',
                  }}
                >
                  {op === 0 ? '⬇️ Entrada' : '⬆️ Saída'}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Upload panel */}
      <XMLUploadPanel
        key={panelResetKey}
        onFilesSelected={handleFilesSelected}
        onValidationChange={handleValidationChange}
        isProcessing={isProcessing}
        isEnabled={Boolean(credentialsValid)}
        selectedModelo={selectedModelo}
        cteOperacao={cteOperacao}
        enabledModels={enabledModels}
        fileErrors={fileErrors}
      />

      {/* Botão processar */}
      {validCount > 0 && !isProcessing && (
        <div style={{ marginTop: '16px' }}>
          <button
            className="btn btn-primary"
            onClick={handleProcess}
            disabled={!canProcess}
            style={{
              width: '100%', padding: '14px',
              fontSize: '15px', fontWeight: 600,
              backgroundColor: canProcess ? '#10b981' : '#9ca3af',
              color: '#fff', border: 'none', borderRadius: '6px',
              cursor: canProcess ? 'pointer' : 'not-allowed',
            }}
          >
            ▶ Processar {validCount} arquivo{validCount !== 1 ? 's' : ''} válido{validCount !== 1 ? 's' : ''}
          </button>
        </div>
      )}
    </div>
  );
}
