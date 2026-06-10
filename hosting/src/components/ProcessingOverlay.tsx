interface ProcessingOverlayProps {
  isProcessing: boolean;
  resultMessage?: string | null;
  resultType?: 'success' | 'error' | null;
  onClose?: () => void;
}

export function ProcessingOverlay({
  isProcessing,
  resultMessage,
  resultType,
  onClose,
}: ProcessingOverlayProps) {
  const showResult = !!resultMessage && resultType;

  if (!isProcessing && !showResult) {
    return null;
  }

  return (
    <div className="processing-overlay" role="status" aria-live="polite" aria-busy={isProcessing}>
      <div className="processing-overlay-backdrop" />
      <div className="processing-overlay-card-minimal">
        <div className="processing-overlay-content">
          {isProcessing && !showResult && (
            <>
              <div className="processing-spinner">⟳</div>
              <h2>Processando XML</h2>
              <p>Por favor, aguarde...</p>
            </>
          )}

          {showResult && (
            <>
              <div className={`processing-result-icon ${resultType}`}>
                {resultType === 'success' ? '✓' : '✕'}
              </div>
              <h2 className={`processing-result-title ${resultType}`}>
                {resultType === 'success' ? 'Sucesso' : 'Erro'}
              </h2>
              <p className="processing-result-message">
                {resultMessage}
              </p>
              <button
                onClick={onClose}
                className="processing-result-button"
              >
                OK
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}