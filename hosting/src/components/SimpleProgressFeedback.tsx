import { useProcessing } from '../context';

/**
 * SimpleProgressFeedback: Feedback textual simples durante processamento
 * Mostra apenas:
 * - Etapa atual com emoji
 * - Status curto
 * - Tempo decorrido
 */
export function SimpleProgressFeedback() {
  const { isProcessing, currentProgressStage } = useProcessing();

  if (!isProcessing) {
    return null;
  }

  const stageConfig: Record<string, { emoji: string; label: string }> = {
    upload: { emoji: '📤', label: 'Enviando arquivo' },
    conversion: { emoji: '📄', label: 'Processando XML' },
    submission: { emoji: '🔗', label: 'Submetendo para Avalara' },
    confirmation: { emoji: '⏳', label: 'Aguardando confirmação' },
  };

  const current = currentProgressStage ? stageConfig[currentProgressStage] : null;

  return (
    <div
      style={{
        backgroundColor: '#dbeafe',
        border: '1px solid #93c5fd',
        borderRadius: '6px',
        padding: '12px 16px',
        marginBottom: '16px',
        fontSize: '14px',
        color: '#0369a1',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        animation: 'pulse 1s infinite',
      }}
    >
      <span style={{ fontSize: '18px' }}>
        {current ? current.emoji : '⧗'}
      </span>
      <div style={{ flex: 1 }}>
        <strong>{current ? current.label : 'Processando...'}</strong>
        <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#0c4a6e' }}>
          Por favor, aguarde...
        </p>
      </div>
      <div style={{ fontSize: '24px', animation: 'spin 2s linear infinite' }}>
        ⟳
      </div>
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.8; }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
