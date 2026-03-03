import React, { useEffect, useState } from 'react';

export type ProgressStage = 'upload' | 'conversion' | 'submission' | 'confirmation' | null;

interface ProgressItem {
  label: string;
  stage: ProgressStage;
  completed: boolean;
  active: boolean;
  error?: boolean;
  percentage: number;
}

interface ProgressBarProps {
  isProcessing: boolean;
  currentStage: ProgressStage;
  uploadProgress?: number; // 0-100
  conversionProgress?: number; // 0-100
  submissionProgress?: number; // 0-100
  confirmationProgress?: number; // 0-100
  hasError?: boolean;
  errorMessage?: string;
}

export function ProgressBar({
  isProcessing,
  currentStage,
  uploadProgress = 0,
  conversionProgress = 0,
  submissionProgress = 0,
  confirmationProgress = 0,
  hasError = false,
  errorMessage = '',
}: ProgressBarProps) {
  const [displayProgress, setDisplayProgress] = useState(0);

  const stages: ProgressItem[] = [
    {
      label: '📤 Upload',
      stage: 'upload',
      completed: uploadProgress === 100 && !hasError,
      active: currentStage === 'upload',
      percentage: uploadProgress,
      error: hasError && currentStage === 'upload',
    },
    {
      label: '🔄 Conversão',
      stage: 'conversion',
      completed: conversionProgress === 100 && !hasError,
      active: currentStage === 'conversion',
      percentage: conversionProgress,
      error: hasError && currentStage === 'conversion',
    },
    {
      label: '📲 Envio',
      stage: 'submission',
      completed: submissionProgress === 100 && !hasError,
      active: currentStage === 'submission',
      percentage: submissionProgress,
      error: hasError && currentStage === 'submission',
    },
    {
      label: '✅ Confirmação',
      stage: 'confirmation',
      completed: confirmationProgress === 100 && !hasError,
      active: currentStage === 'confirmation',
      percentage: confirmationProgress,
      error: hasError && currentStage === 'confirmation',
    },
  ];

  // Calcular progresso geral
  useEffect(() => {
    const totalPercentage = Math.round(
      (uploadProgress + conversionProgress + submissionProgress + confirmationProgress) / 4
    );
    setDisplayProgress(Math.max(displayProgress, totalPercentage));
  }, [uploadProgress, conversionProgress, submissionProgress, confirmationProgress, displayProgress]);

  if (!isProcessing) {
    return null;
  }

  return (
    <div className="progress-bar-container">
      <div className="overall-progress-section">
        <div className="progress-header">
          <h3>🔄 Processando...</h3>
          <span className="progress-percentage">{displayProgress}%</span>
        </div>

        <div className="progress-track">
          <div
            className={`progress-fill ${hasError ? 'error' : ''}`}
            style={{ width: `${displayProgress}%` }}
          />
        </div>

        {hasError && errorMessage && (
          <div className="progress-error-message">
            ⚠️ {errorMessage}
          </div>
        )}
      </div>

      <div className="stages-progress-section">
        <div className="stages-grid">
          {stages.map((stage) => (
            <div
              key={stage.stage}
              className={`stage-item ${stage.active ? 'active' : ''} ${
                stage.completed ? 'completed' : ''
              } ${stage.error ? 'error' : ''}`}
            >
              <div className="stage-label">
                {stage.label} {stage.completed ? '✓' : ''}
              </div>

              <div className="stage-progress-track">
                <div
                  className={`stage-progress-fill ${stage.error ? 'error' : ''}`}
                  style={{ width: `${stage.percentage}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
