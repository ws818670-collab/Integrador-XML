import { useFiles } from '../context';

/**
 * UploadQueue: Fila de upload com progresso por arquivo
 * Mostra: - Lista de arquivos com status
 *         - Progresso: upload % | parse % | validação %
 *         - Ações: remover, substituir, revalidar, ver erro
 *         - Botões: Limpar lista, Adicionar mais
 */
export function UploadQueue() {
  const { uploaded, removeFile, clearFiles, updateFileProgress, revalidateFile } = useFiles();

  if (!uploaded || uploaded.length === 0) {
    return (
      <div style={{
        backgroundColor: 'white',
        border: '1px dashed #cbd5e1',
        borderRadius: '8px',
        padding: '40px 20px',
        textAlign: 'center',
      }}>
        <div style={{ fontSize: '48px', marginBottom: '12px' }}>📁</div>
        <p style={{
          margin: '0 0 12px 0',
          fontSize: '14px',
          fontWeight: '500',
          color: '#475569',
        }}>
          Nenhum arquivo carregado
        </p>
        <p style={{
          margin: 0,
          fontSize: '13px',
          color: '#94a3b8',
        }}>
          Clique em "Adicionar arquivos" para começar
        </p>
      </div>
    );
  }

  // Calcular progresso médio por arquivo
  const getFileProgress = (file: typeof uploaded[0]) => {
    const avg = (file.uploadProgress + file.parseProgress + file.validationProgress) / 3;
    return Math.round(avg);
  };

  // Status badge
  const getStatusBadge = (status: string) => {
    const config = {
      pending: { label: '⧗ Pendente', bg: '#f3f4f6', color: '#64748b' },
      uploading: { label: '⬆ Enviando', bg: '#dbeafe', color: '#0369a1' },
      parsing: { label: '📄 Lendo', bg: '#fef3c7', color: '#92400e' },
      validating: { label: '✓ Validando', bg: '#fce7f3', color: '#be185d' },
      success: { label: '✓ Sucesso', bg: '#dcfce7', color: '#15803d' },
      failed: { label: '✕ Erro', bg: '#fee2e2', color: '#991b1b' },
      replaced: { label: '↻ Substituído', bg: '#f0f9ff', color: '#0c4a6e' },
    };
    return config[status as keyof typeof config] || config.pending;
  };

  return (
    <div style={{
      backgroundColor: 'white',
      border: '1px solid #e5e7eb',
      borderRadius: '8px',
      overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        padding: '16px 20px',
        borderBottom: '1px solid #e5e7eb',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#f9fafb',
      }}>
        <div>
          <h3 style={{
            margin: '0 0 4px 0',
            fontSize: '14px',
            fontWeight: '600',
            color: '#0f172a',
          }}>
            Fila de Upload
          </h3>
          <p style={{
            margin: 0,
            fontSize: '12px',
            color: '#64748b',
          }}>
            {uploaded.length} arquivo(s) pronto(s)
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={clearFiles}
            style={{
              padding: '6px 12px',
              backgroundColor: '#fee2e2',
              border: '1px solid #fecaca',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: '500',
              color: '#991b1b',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLButtonElement).style.backgroundColor = '#fecaca';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.backgroundColor = '#fee2e2';
            }}
          >
            🗑 Limpar lista
          </button>
          <button
            style={{
              padding: '6px 12px',
              backgroundColor: '#dbeafe',
              border: '1px solid #bfdbfe',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: '500',
              color: '#0369a1',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLButtonElement).style.backgroundColor = '#bfdbfe';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.backgroundColor = '#dbeafe';
            }}
          >
            + Adicionar mais
          </button>
        </div>
      </div>

      {/* File List */}
      <div style={{ maxHeight: '400px', overflow: 'auto' }}>
        {uploaded.map((file, idx) => {
          const statusConfig = getStatusBadge(file.status);
          const progress = getFileProgress(file);

          return (
            <div
              key={file.id}
              style={{
                padding: '16px 20px',
                borderBottom: idx < uploaded.length - 1 ? '1px solid #f1f5f9' : 'none',
                backgroundColor: file.status === 'failed' ? '#fef2f2' : 'white',
              }}
            >
              {/* File Header */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'start',
                marginBottom: '12px',
              }}>
                <div style={{ flex: 1 }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginBottom: '4px',
                  }}>
                    <span style={{ fontSize: '14px' }}>📄</span>
                    <span style={{
                      fontSize: '13px',
                      fontWeight: '500',
                      color: '#0f172a',
                      wordBreak: 'break-word',
                    }}>
                      {file.name}
                    </span>
                    <span style={{
                      fontSize: '11px',
                      color: '#94a3b8',
                    }}>
                      ({(file.size / 1024).toFixed(2)} KB)
                    </span>
                  </div>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}>
                    <span
                      style={{
                        display: 'inline-block',
                        fontSize: '11px',
                        padding: '2px 8px',
                        borderRadius: '3px',
                        backgroundColor: statusConfig.bg,
                        color: statusConfig.color,
                        fontWeight: '500',
                      }}
                    >
                      {statusConfig.label}
                    </span>
                    {file.modelo && (
                      <span style={{
                        fontSize: '11px',
                        padding: '2px 6px',
                        backgroundColor: '#f3f4f6',
                        borderRadius: '3px',
                        color: '#64748b',
                      }}>
                        NF-e {file.modelo}
                      </span>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', gap: '4px', marginLeft: '12px' }}>
                  {file.status === 'failed' && (
                    <button
                      onClick={() => revalidateFile(file.id)}
                      style={{
                        padding: '4px 8px',
                        backgroundColor: '#fef3c7',
                        border: '1px solid #fcd34d',
                        borderRadius: '3px',
                        fontSize: '11px',
                        color: '#92400e',
                        cursor: 'pointer',
                        fontWeight: '500',
                      }}
                      title="Tentar validar novamente"
                    >
                      ↻ Retry
                    </button>
                  )}
                  <button
                    onClick={() => removeFile(file.id)}
                    style={{
                      padding: '4px 8px',
                      backgroundColor: '#fee2e2',
                      border: '1px solid #fecaca',
                      borderRadius: '3px',
                      fontSize: '11px',
                      color: '#991b1b',
                      cursor: 'pointer',
                      fontWeight: '500',
                    }}
                    title="Remover arquivo"
                  >
                    ✕ Remover
                  </button>
                </div>
              </div>

              {/* Progress Bar with 3 stages */}
              <div style={{ marginBottom: '8px' }}>
                <div style={{
                  display: 'flex',
                  gap: '4px',
                  height: '6px',
                }}>
                  {/* Upload Stage */}
                  <div style={{
                    flex: 1,
                    backgroundColor: file.uploadProgress === 100 ? '#d1fae5' : '#e5e7eb',
                    borderRadius: '3px',
                    overflow: 'hidden',
                    position: 'relative',
                  }}>
                    <div
                      style={{
                        height: '100%',
                        backgroundColor: file.uploadProgress === 100 ? '#10b981' : '#3b82f6',
                        width: `${file.uploadProgress}%`,
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>

                  {/* Parse Stage */}
                  <div style={{
                    flex: 1,
                    backgroundColor: file.parseProgress === 100 ? '#d1fae5' : '#e5e7eb',
                    borderRadius: '3px',
                    overflow: 'hidden',
                    position: 'relative',
                  }}>
                    <div
                      style={{
                        height: '100%',
                        backgroundColor: file.parseProgress === 100 ? '#10b981' : '#f59e0b',
                        width: `${file.parseProgress}%`,
                        transition: 'width 0.3s ease',
                        opacity: file.uploadProgress === 100 ? 1 : 0.4,
                      }}
                    />
                  </div>

                  {/* Validation Stage */}
                  <div style={{
                    flex: 1,
                    backgroundColor: file.validationProgress === 100 ? '#d1fae5' : '#e5e7eb',
                    borderRadius: '3px',
                    overflow: 'hidden',
                    position: 'relative',
                  }}>
                    <div
                      style={{
                        height: '100%',
                        backgroundColor: file.validationProgress === 100 ? '#10b981' : '#8b5cf6',
                        width: `${file.validationProgress}%`,
                        transition: 'width 0.3s ease',
                        opacity: file.parseProgress === 100 ? 1 : 0.4,
                      }}
                    />
                  </div>
                </div>

                {/* Progress labels */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: '4px',
                  fontSize: '10px',
                  color: '#94a3b8',
                }}>
                  <span>Envio {file.uploadProgress}%</span>
                  <span>Leitura {file.parseProgress}%</span>
                  <span>Validação {file.validationProgress}%</span>
                </div>
              </div>

              {/* Progress Summary */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '11px',
                color: '#64748b',
              }}>
                <span>Progresso: {progress}%</span>
                <span>Atualizado: {new Date(file.lastUpdated).toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}</span>
              </div>

              {/* Error Message */}
              {file.error && (
                <div style={{
                  marginTop: '8px',
                  padding: '8px 10px',
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: '4px',
                  fontSize: '11px',
                  color: '#7f1d1d',
                }}>
                  <div style={{ fontWeight: '500', marginBottom: '4px' }}>Erro:</div>
                  <code style={{
                    display: 'block',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    fontFamily: 'monospace',
                    fontSize: '10px',
                  }}>
                    {file.error}
                  </code>
                  <button
                    onClick={() => alert(file.error)}
                    style={{
                      marginTop: '4px',
                      padding: '2px 6px',
                      backgroundColor: 'transparent',
                      border: '1px solid #fecaca',
                      borderRadius: '2px',
                      fontSize: '10px',
                      color: '#991b1b',
                      cursor: 'pointer',
                      fontWeight: '500',
                    }}
                  >
                    Ver completo
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer Summary */}
      <div style={{
        padding: '12px 20px',
        backgroundColor: '#f9fafb',
        borderTop: '1px solid #e5e7eb',
        fontSize: '12px',
        color: '#64748b',
        display: 'flex',
        justifyContent: 'space-between',
      }}>
        <span>
          ✓ {uploaded.filter(f => f.status === 'success').length} completado(s) |
          ⧗ {uploaded.filter(f => ['pending', 'uploading', 'parsing', 'validating'].includes(f.status)).length} em processamento |
          ✕ {uploaded.filter(f => f.status === 'failed').length} com erro(s)
        </span>
        <span>
          Total: {(uploaded.reduce((sum, f) => sum + f.size, 0) / 1024).toFixed(2)} KB
        </span>
      </div>
    </div>
  );
}
