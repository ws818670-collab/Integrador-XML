import { useState, useEffect } from 'react';
import { useProcessing } from '../context';

/**
 * ProcessingTimeline: Timeline visual das 4 etapas de processamento
 * Mostra: - Upload -> Conversion -> Submission -> Confirmation
 *         - Status por etapa: em andamento, concluída, falhou, aguardando
 *         - Tempo decorrido e última atualização
 *         - Botão de retry contextual se falhou
 */
export function ProcessingTimeline() {
  const {
    isProcessing,
    currentProgressStage,
    uploadProgress,
    conversionProgress,
    submissionProgress,
    confirmationProgress,
    error,
  } = useProcessing();

  const [elapsedTime, setElapsedTime] = useState(0);
  const [startTime] = useState(Date.now());

  // Atualizar tempo decorrido
  useEffect(() => {
    if (!isProcessing) {
      setElapsedTime(0);
      return;
    }

    const interval = setInterval(() => {
      setElapsedTime(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);

    return () => clearInterval(interval);
  }, [isProcessing, startTime]);

  // Se não está processando, mostrar aviso
  if (!isProcessing) {
    return (
      <div style={{
        backgroundColor: '#f9fafb',
        border: '1px dashed #cbd5e1',
        borderRadius: '8px',
        padding: '24px 20px',
        textAlign: 'center',
      }}>
        <p style={{
          margin: 0,
          fontSize: '13px',
          color: '#94a3b8',
        }}>
          ⧗ Processamento aguardando... Será iniciado após clicar em "Processar".
        </p>
      </div>
    );
  }

  // Determinar status de cada etapa
  const getStageStatus = (stage: string, stageProgress: number) => {
    if (currentProgressStage === stage) return 'active';
    if (currentProgressStage === 'upload' && ['conversion', 'submission', 'confirmation'].includes(stage)) return 'pending';
    if (stageProgress === 100) return 'completed';
    if (error && currentProgressStage === stage) return 'failed';
    return 'pending';
  };

  const stages = [
    { id: 'upload', label: 'Upload', progress: uploadProgress },
    { id: 'conversion', label: 'Conversão', progress: conversionProgress },
    { id: 'submission', label: 'Submissão', progress: submissionProgress },
    { id: 'confirmation', label: 'Confirmação', progress: confirmationProgress },
  ];

  // Formatar tempo (00:00:00)
  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div style={{
      backgroundColor: 'white',
      border: '1px solid #e5e7eb',
      borderRadius: '8px',
      padding: '20px',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '24px',
      }}>
        <h3 style={{
          margin: 0,
          fontSize: '14px',
          fontWeight: '600',
          color: '#0f172a',
        }}>
          📊 Timeline de Processamento
        </h3>
        <div style={{
          display: 'flex',
          gap: '16px',
          fontSize: '12px',
        }}>
          <div>
            <span style={{ color: '#94a3b8' }}>Tempo decorrido:</span>
            <span style={{
              marginLeft: '6px',
              fontWeight: '600',
              color: '#0f172a',
              fontFamily: 'monospace',
            }}>
              {formatTime(elapsedTime)}
            </span>
          </div>
        </div>
      </div>

      {/* Timeline */}
      <div style={{
        position: 'relative',
        paddingBottom: '20px',
      }}>
        {/* Connecting Line */}
        <div
          style={{
            position: 'absolute',
            top: '24px',
            left: '32px',
            right: '32px',
            height: '2px',
            backgroundColor: '#e5e7eb',
            zIndex: 0,
            pointerEvents: 'none',
          }}
        />

        {/* Stages */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          position: 'relative',
          zIndex: 1,
        }}>
        {stages.map((stage) => {
            const status = getStageStatus(stage.id, stage.progress);
            const statusConfig = {
              active: {
                circle: '#3b82f6',
                icon: '⊙',
                label: 'Em andamento',
                bg: '#dbeafe',
              },
              completed: {
                circle: '#10b981',
                icon: '✓',
                label: 'Concluído',
                bg: '#d1fae5',
              },
              failed: {
                circle: '#ef4444',
                icon: '✕',
                label: 'Falhou',
                bg: '#fee2e2',
              },
              pending: {
                circle: '#cbd5e1',
                icon: '◯',
                label: 'Aguardando',
                bg: '#f3f4f6',
              },
            };

            const config = statusConfig[status as keyof typeof statusConfig];

            return (
              <div
                key={stage.id}
                style={{
                  flex: 1,
                  textAlign: 'center',
                  position: 'relative',
                }}
              >
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '8px',
                }}>
                  {/* Circle */}
                  <div
                    style={{
                      position: 'relative',
                      width: '48px',
                      height: '48px',
                      borderRadius: '50%',
                      backgroundColor: config.bg,
                      border: `2px solid ${config.circle}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '20px',
                      color: config.circle,
                      fontWeight: 'bold',
                      transition: 'all 0.3s',
                      cursor: 'pointer',
                    }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.transform = 'scale(1.1)';
                      (e.currentTarget as HTMLElement).style.boxShadow = `0 0 12px ${config.circle}`;
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.transform = 'scale(1)';
                      (e.currentTarget as HTMLElement).style.boxShadow = 'none';
                    }}
                  >
                    {config.icon}
                  </div>

                  {/* Stage Label */}
                  <div style={{ minHeight: '48px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span style={{
                      fontSize: '13px',
                      fontWeight: '600',
                      color: '#0f172a',
                    }}>
                      {stage.label}
                    </span>
                    <span style={{
                      fontSize: '11px',
                      color: config.circle,
                      fontWeight: '500',
                    }}>
                      {config.label}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  {(status === 'active' || (status === 'pending' && stage.progress > 0)) && (
                    <div style={{
                      width: '100%',
                      height: '4px',
                      backgroundColor: '#e5e7eb',
                      borderRadius: '2px',
                      overflow: 'hidden',
                      marginTop: '4px',
                    }}>
                      <div
                        style={{
                          height: '100%',
                          backgroundColor: config.circle,
                          width: `${stage.progress}%`,
                          transition: 'width 0.3s ease',
                        }}
                      />
                    </div>
                  )}

                  {/* Progress Percentage */}
                  {stage.progress >= 0 && stage.progress < 100 && (
                    <span style={{
                      fontSize: '10px',
                      color: '#94a3b8',
                      fontWeight: '500',
                    }}>
                      {stage.progress}%
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Error Section with Retry */}
      {error && (
        <div style={{
          marginTop: '20px',
          padding: '12px 16px',
          backgroundColor: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '6px',
          borderLeft: '4px solid #ef4444',
        }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'start',
            gap: '12px',
          }}>
            <div style={{ flex: 1 }}>
              <p style={{
                margin: '0 0 6px 0',
                fontSize: '12px',
                fontWeight: '600',
                color: '#991b1b',
              }}>
                ✕ Erro na etapa "{currentProgressStage}"
              </p>
              <code style={{
                display: 'block',
                fontSize: '11px',
                color: '#7f1d1d',
                fontFamily: 'monospace',
                padding: '4px',
                backgroundColor: 'rgba(0, 0, 0, 0.05)',
                borderRadius: '3px',
                maxHeight: '80px',
                overflow: 'auto',
                wordBreak: 'break-word',
              }}>
                {error}
              </code>
            </div>
            <button
              style={{
                padding: '6px 12px',
                backgroundColor: '#fecaca',
                border: '1px solid #f87171',
                borderRadius: '4px',
                fontSize: '11px',
                fontWeight: '600',
                color: '#991b1b',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.backgroundColor = '#f87171';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.backgroundColor = '#fecaca';
              }}
            >
              ↻ Retry
            </button>
          </div>
        </div>
      )}

      {/* Status Summary */}
      <div style={{
        marginTop: '16px',
        padding: '12px',
        backgroundColor: '#f9fafb',
        borderRadius: '6px',
        fontSize: '12px',
        color: '#64748b',
        textAlign: 'center',
      }}>
        {currentProgressStage === 'confirmation' && confirmationProgress === 100 ? (
          <span style={{ color: '#15803d', fontWeight: '600' }}>
            ✓ Processamento concluído com sucesso!
          </span>
        ) : (
          <span>
            Etapa atual: <strong style={{ color: '#0f172a' }}>"{currentProgressStage}"</strong> |
            Progresso total: <strong>{Math.round((uploadProgress + conversionProgress + submissionProgress + confirmationProgress) / 4)}%</strong>
          </span>
        )}
      </div>
    </div>
  );
}
