import React from 'react';
import { EmptyState } from './EmptyState';
import { isValidXML, readXMLFile, detectXMLModelo } from '../services/xmlService';
import { useUI } from '../context/useAppHooks';

interface XMLFile {
  id: string;
  name: string;
  size: number;
  modelo?: '55' | '57';
  uploadedAt: Date;
}

interface FileValidationStatus {
  index: number;
  fileName: string;
  size: number;
  isValid: boolean;
  modelo?: '55' | '57';
  error?: string;
}

interface XMLUploadPanelProps {
  onFilesSelected: (files: File[]) => void;
  onValidationChange?: (validFiles: File[], invalidCount: number) => void;
  isProcessing?: boolean;
  uploadedFiles?: XMLFile[];
  onRemoveFile?: (fileId: string) => void;
  isEnabled?: boolean;
  selectedModelo?: '55' | '57';
  cteOperacao?: 0 | 1 | null;
  enabledModels?: ('55' | '57')[]; // Modelos habilitados para o cliente
  fileErrors?: Record<string, string>; // fileName → errorMessage (erros de backend por arquivo)
}

export function XMLUploadPanel({
  onFilesSelected,
  onValidationChange,
  isProcessing = false,
  uploadedFiles = [],
  onRemoveFile,
  isEnabled = true,
  selectedModelo = '55',
  cteOperacao = null,
  enabledModels = ['55', '57'],
  fileErrors = {},
}: XMLUploadPanelProps) {
  const [dragActive, setDragActive] = React.useState(false);
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [fileValidations, setFileValidations] = React.useState<Record<number, FileValidationStatus>>({});
  const [isValidating, setIsValidating] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const isCteOperacaoMissing = selectedModelo === '57' && cteOperacao === null;
  const isModeloDisabled = !enabledModels.includes(selectedModelo);
  const { toggleCredentialsModal } = useUI();
  const isUploadBlocked = !isEnabled || isCteOperacaoMissing || isModeloDisabled;

  const handleDrag = (e: React.DragEvent<HTMLDivElement>) => {
    if (isUploadBlocked) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (isUploadBlocked) {
      if (!isEnabled) {
        alert('⚠️ Insira as credenciais para habilitar o upload');
      } else if (isModeloDisabled) {
        alert(`⚠️ O modelo ${selectedModelo} está desabilitado para este cliente. Selecione um modelo habilitado.`);
      } else if (isCteOperacaoMissing) {
        alert('⚠️ Selecione a operação do CTe antes de enviar XMLs');
      }
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    const files = Array.from(e.dataTransfer.files).filter(
      (file) => file.type === 'text/xml' || file.name.endsWith('.xml')
    );

    if (files.length === 0) {
      alert('❌ Por favor, selecione apenas arquivos XML');
      return;
    }

    handleFilesSelected(files);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isUploadBlocked) {
      if (!isEnabled) {
        alert('⚠️ Insira as credenciais para habilitar o upload');
      } else if (isModeloDisabled) {
        alert(`⚠️ O modelo ${selectedModelo} está desabilitado para este cliente. Selecione um modelo habilitado.`);
      } else if (isCteOperacaoMissing) {
        alert('⚠️ Selecione a operação do CTe antes de enviar XMLs');
      }
      return;
    }
    if (e.target.files) {
      const files = Array.from(e.target.files);
      handleFilesSelected(files);
    }
  };

  const handleFilesSelected = (files: File[]) => {
    if (isUploadBlocked) return;
    setSelectedFiles((prev) => [...prev, ...files]);
    onFilesSelected(files);
    
    // Validar cada arquivo imediatamente (P1: Validação imediata)
    validateFilesImmediately(files, selectedFiles.length);
  };

  const validateFilesImmediately = async (newFiles: File[], startIndex: number) => {
    setIsValidating(true);
    const validations: Record<number, FileValidationStatus> = {};

    for (let i = 0; i < newFiles.length; i++) {
      const file = newFiles[i];
      const fileIndex = startIndex + i;
      const maxSize = 10 * 1024 * 1024; // 10MB

      try {
        // Validar tamanho
        if (file.size > maxSize) {
          validations[fileIndex] = {
            index: fileIndex,
            fileName: file.name,
            size: file.size,
            isValid: false,
            error: `Arquivo muito grande (${formatFileSize(file.size)}). Máximo: 10MB`
          };
          continue;
        }

        // Ler e validar XML
        const xmlContent = await readXMLFile(file);
        const isValid = isValidXML(xmlContent);

        if (!isValid) {
          validations[fileIndex] = {
            index: fileIndex,
            fileName: file.name,
            size: file.size,
            isValid: false,
            error: 'Arquivo XML inválido. Verifique a estrutura do arquivo.'
          };
          continue;
        }

        // Detectar modelo
        const modelo = detectXMLModelo(xmlContent);
        if (!modelo) {
          validations[fileIndex] = {
            index: fileIndex,
            fileName: file.name,
            size: file.size,
            isValid: false,
            error: 'Modelo não identificado. Suportamos apenas NFe (55) e CTe (57).'
          };
          continue;
        }

        // Arquivo válido
        validations[fileIndex] = {
          index: fileIndex,
          fileName: file.name,
          size: file.size,
          isValid: true,
          modelo: modelo
        };
      } catch (error) {
        validations[fileIndex] = {
          index: fileIndex,
          fileName: file.name,
          size: file.size,
          isValid: false,
          error: error instanceof Error ? error.message : 'Erro ao validar arquivo'
        };
      }
    }

    setFileValidations((prev) => ({ ...prev, ...validations }));
    setIsValidating(false);
  };

  // Notifica o pai sempre que as validações mudam
  React.useEffect(() => {
    if (!onValidationChange) return;
    const validFiles = selectedFiles.filter((_, i) => fileValidations[i]?.isValid === true);
    const invalidCount = Object.values(fileValidations).filter(v => !v.isValid).length;
    onValidationChange(validFiles, invalidCount);
  }, [fileValidations, selectedFiles]);

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  return (
    <div className="card xml-upload-panel">
      <h2>📁 Arquivos XML</h2>
      <p style={{ color: '#64748b', fontSize: '14px', marginBottom: '16px' }}>
        Arraste ou selecione seus arquivos
      </p>

      {!isEnabled && (
        <EmptyState
          type="no-credentials"
          title="Credenciais não configuradas"
          description="Para começar a processar arquivos, configure as credenciais de integração com a plataforma Avalara."
          actionLabel="🔐 Configurar Credenciais"
          onAction={toggleCredentialsModal}
          details={[
            'Insira seu Client ID e Client Secret',
            'Selecione o ambiente (Sandbox ou Produção)',
            'Clique em "Validar e Salvar"'
          ]}
        />
      )}

      {isEnabled && isModeloDisabled && (
        <EmptyState
          type="custom"
          icon="⛔"
          title="Modelo desabilitado"
          description={`O modelo ${selectedModelo} está desabilitado para este cliente.`}
          details={[
            `Selecione um modelo habilitado na aba de "Executar Integração"`,
            'Modelos disponíveis: depende da configuração do seu cliente'
          ]}
        />
      )}

      {isEnabled && !isModeloDisabled && isCteOperacaoMissing && (
        <EmptyState
          type="custom"
          icon="⚙️"
          title="Configuração incompleta do CTe"
          description="Para envioo de CTe (Modelo 57), é necessário especificar a operação."
          details={[
            'Acesse a seção "🚀 Executar Integração"',
            'Selecione a operação: Entrada ou Saída',
            'Após configurar, o upload será habilitado'
          ]}
        />
      )}

      {isEnabled && !isModeloDisabled && !isCteOperacaoMissing && (
        <>
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          className={`upload-drop-zone ${dragActive ? 'active' : ''}`}
          style={{
            border: dragActive ? '2px solid #3b82f6' : '2px dashed #cbd5e1',
            borderRadius: '8px',
            padding: '32px',
            textAlign: 'center',
            cursor: isUploadBlocked ? 'not-allowed' : 'pointer',
            backgroundColor: isUploadBlocked ? '#f1f5f9' : dragActive ? '#eff6ff' : '#f8fafc',
            transition: 'all 0.3s ease',
            marginBottom: '16px'
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".xml"
            onChange={handleFileInput}
            disabled={isUploadBlocked}
            style={{ display: 'none' }}
          />
          
          <div style={{ fontSize: '32px', marginBottom: '8px' }}>📤</div>
          <p style={{ fontSize: '16px', fontWeight: '500', marginBottom: '4px', color: '#1a202c' }}>
            Arraste arquivos XML aqui ou clique para selecionar
          </p>
          <p style={{ fontSize: '13px', color: '#64748b' }}>
            Formatos suportados: .xml | Tamanho máximo: 10MB por arquivo
          </p>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="btn btn-secondary"
            style={{ marginTop: '16px' }}
            disabled={isUploadBlocked || isProcessing}
          >
            🔍 Selecionar Arquivos
          </button>
        </div>

        {/* Lista de Arquivos Selecionados */}
        {selectedFiles.length > 0 && (
        <div className="files-list">
          <h3 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '12px', color: '#1a202c' }}>
            📋 Arquivos para Processar ({selectedFiles.length})
            {isValidating && <span style={{ fontSize: '12px', color: '#64748b', marginLeft: '8px' }}>🔄 Validando...</span>}
          </h3>
          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 110px 130px 90px',
                gap: '12px',
                padding: '10px 12px',
                backgroundColor: '#eef2ff',
                borderBottom: '1px solid #cbd5e1',
                fontSize: '11px',
                fontWeight: 700,
                color: '#334155',
                textTransform: 'uppercase',
                letterSpacing: '0.04em'
              }}
            >
              <span>Nome</span>
              <span>Tamanho</span>
              <span>Status</span>
              <span style={{ textAlign: 'center' }}>Ação</span>
            </div>
            {selectedFiles.map((file, index) => {
              const validation = fileValidations[index];
              const statusIcon = validation?.isValid ? '✅' : '❌';
              const statusLabel = !validation
                ? 'Aguardando validação'
                : validation.isValid
                  ? 'Pronto'
                  : 'Inválido';
              const statusColor = validation?.isValid
                ? { bg: '#f0fdf4', border: '#bbf7d0', text: '#166534' }
                : { bg: '#fef2f2', border: '#fecaca', text: '#991b1b' };

              return (
                <div
                  key={index}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 110px 130px 90px',
                    gap: '12px',
                    padding: '12px',
                    borderBottom: index < selectedFiles.length - 1 ? '1px solid #e2e8f0' : 'none',
                    backgroundColor: validation ? (validation.isValid ? '#f0fdf4' : '#fef2f2') : '#f8fafc'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', minWidth: 0 }}>
                    <span style={{ fontSize: '18px', marginTop: '2px', flexShrink: 0 }}>{statusIcon}</span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '4px' }}>
                        <p style={{ fontSize: '13px', fontWeight: '500', color: '#1a202c', margin: '0', wordBreak: 'break-word' }}>
                          {file.name}
                        </p>
                        {validation?.modelo && (
                          <span style={{
                            fontSize: '11px',
                            padding: '2px 8px',
                            backgroundColor: validation.modelo === '55' ? '#dbeafe' : '#fef3c7',
                            color: validation.modelo === '55' ? '#0c4a6e' : '#92400e',
                            borderRadius: '3px',
                            fontWeight: '600',
                            whiteSpace: 'nowrap'
                          }}>
                            Modelo {validation.modelo}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '12px', fontSize: '12px', color: '#64748b' }}>
                        {isValidating && !validation && <span>🔄 Validando...</span>}
                      </div>
                      {validation?.error && (
                        <div style={{
                          marginTop: '6px', padding: '8px',
                          backgroundColor: '#fecaca', border: '1px solid #f87171',
                          borderRadius: '4px', fontSize: '12px', color: '#991b1b'
                        }}>
                          ⚠️ {validation.error}
                        </div>
                      )}
                      {fileErrors[file.name] && (
                        <div style={{
                          marginTop: '6px', padding: '8px',
                          backgroundColor: '#fef2f2', border: '1px solid #fca5a5',
                          borderRadius: '4px', fontSize: '12px', color: '#b91c1c'
                        }}>
                          ❌ Backend: {fileErrors[file.name]}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ fontSize: '12px', color: '#64748b', display: 'flex', alignItems: 'center' }}>
                    {formatFileSize(file.size)}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <span style={{
                      fontSize: '11px',
                      padding: '4px 8px',
                      borderRadius: '999px',
                      border: `1px solid ${validation ? statusColor.border : '#cbd5e1'}`,
                      color: validation ? statusColor.text : '#475569',
                      backgroundColor: validation ? statusColor.bg : '#f1f5f9',
                      fontWeight: 700,
                      whiteSpace: 'nowrap'
                    }}>
                      {statusLabel}
                    </span>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
                      setFileValidations((prev) => {
                        return Object.fromEntries(
                          Object.entries(prev)
                            .filter(([i]) => Number(i) !== index)
                            .map(([, v], newIdx) => [newIdx, v])
                        );
                      });
                    }}
                    className="btn btn-sm"
                    style={{
                      backgroundColor: '#f1f5f9',
                      color: '#475569',
                      border: '1px solid #cbd5e1',
                      cursor: 'pointer',
                      padding: '6px 12px',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: '500',
                      flexShrink: 0,
                      transition: 'all 0.2s'
                    }}
                    disabled={isProcessing}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLButtonElement).style.backgroundColor = '#e2e8f0';
                      (e.currentTarget as HTMLButtonElement).style.borderColor = '#94a3b8';
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLButtonElement).style.backgroundColor = '#f1f5f9';
                      (e.currentTarget as HTMLButtonElement).style.borderColor = '#cbd5e1';
                    }}
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>

          {/* Resumo de Validação */}
          {Object.keys(fileValidations).length > 0 && (
            <div style={{ marginTop: '12px', display: 'flex', gap: '16px', fontSize: '13px' }}>
              {Object.values(fileValidations).filter(v => v.isValid).length > 0 && (
                <div style={{ color: '#166534', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>✅ {Object.values(fileValidations).filter(v => v.isValid).length} válido(s)</span>
                </div>
              )}
              {Object.values(fileValidations).filter(v => !v.isValid).length > 0 && (
                <div style={{ color: '#991b1b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>❌ {Object.values(fileValidations).filter(v => !v.isValid).length} inválido(s)</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Lista de Arquivos Enviados (do Backend) */}
      {uploadedFiles.length > 0 && (
        <div className="uploaded-files-list" style={{ marginTop: '16px' }}>
          <h3 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '12px', color: '#1a202c' }}>
            📦 Arquivos no Sistema ({uploadedFiles.length})
          </h3>
          <div
            style={{
              backgroundColor: '#f0f9ff',
              border: '1px solid #bae6fd',
              borderRadius: '6px',
              overflow: 'hidden'
            }}
          >
            {uploadedFiles.map((file, index) => (
              <div
                key={file.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '12px',
                  borderBottom: index < uploadedFiles.length - 1 ? '1px solid #bae6fd' : 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
                  <span style={{ fontSize: '16px' }}>
                    {file.modelo === '55' ? '📄' : file.modelo === '57' ? '🚚' : '📋'}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: '13px', fontWeight: '500', color: '#1a202c', margin: '0' }}>
                      {file.name}
                    </p>
                    <p style={{ fontSize: '12px', color: '#64748b', margin: '4px 0 0 0' }}>
                      {file.modelo && `Modelo ${file.modelo} • `}
                      {formatFileSize(file.size)}
                    </p>
                  </div>
                </div>
                {onRemoveFile && (
                  <button
                    onClick={() => onRemoveFile(file.id)}
                    className="btn btn-sm"
                    style={{
                      backgroundColor: '#fecaca',
                      color: '#991b1b',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '6px 12px',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: '500'
                    }}
                    disabled={isProcessing}
                  >
                    ✕ Remover
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
        )}

        {/* Info adicional */}
        <div
          style={{
            marginTop: '16px',
            padding: '12px',
            backgroundColor: '#fef3c7',
            border: '1px solid #fcd34d',
            borderRadius: '6px',
            fontSize: '13px',
            color: '#92400e'
          }}
        >
          💡 <strong>Dica:</strong> Você pode selecionar múltiplos arquivos XML de uma vez. Eles serão processados sequencialmente.
        </div>
        </>
      )}
    </div>
  );
}
