import { ReadinessChecklist } from '../components/ReadinessChecklist';
import { UploadQueue } from '../components/UploadQueue';
import { ProcessingOverlay } from '../components/ProcessingOverlay';
import { XMLUploadPanel } from '../components/XMLUploadPanel';
import { useProcessing, useFiles, useClients, useCredentials, useLogs } from '../context';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase-config';
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import homeProcessFlow from '../assets/home-process-flow.svg';

/**
 * MainPage: Página principal com upload e processamento de arquivos
 * Deep link: /
 * Inclui: checklist, upload queue, timeline de processamento
 */
export function MainPage() {
  const location = useLocation();
  const [uploadPanelResetKey, setUploadPanelResetKey] = useState(0);
  const {
    isProcessing,
    currentProgressStage,
    error,
    resultMessage,
    resultType,
    startProcessing,
    stopProcessing,
    setProgressStage,
    setProgress,
    setProcessingResult,
  } = useProcessing();
  const { uploaded, addFiles, selectedModelo, cteOperacao, clearFiles, updateFileProgress, setCteOperacao, setSelectedModelo } = useFiles();
  const { selectedClientId, clients } = useClients();
  const { validated: credentialsValid, environment } = useCredentials();
  const { refreshLogs } = useLogs();

  // Obter modelos habilitados do cliente selecionado
  const selectedClient = clients.find(c => c.id === selectedClientId);
  const enabledModels = selectedClient?.enabledModels || ['55', '57'];
  const showIntegrationFlow = new URLSearchParams(location.search).get('view') === 'integration';
  const preCheckItems = [
    { ok: Boolean(selectedClientId), label: 'Cliente selecionado' },
    { ok: Boolean(credentialsValid), label: 'Credenciais validadas' },
    { ok: uploaded.length > 0, label: 'XMLs carregados' },
    { ok: selectedModelo === '55' || (selectedModelo === '57' && cteOperacao !== null), label: 'Modelo e operacao configurados' },
  ];
  const pendingPreCheckItems = preCheckItems.filter((item) => !item.ok).map((item) => item.label);
  const processButtonTooltip = pendingPreCheckItems.length > 0
    ? `Pendencias: ${pendingPreCheckItems.join(' | ')}`
    : 'Tudo pronto para processar';
  const readyChecksCount = [
    Boolean(selectedClientId),
    Boolean(credentialsValid),
    uploaded.length > 0,
    selectedModelo === '55' || (selectedModelo === '57' && cteOperacao !== null),
  ].filter(Boolean).length;

  const handleFilesSelected = (files: File[]) => {
    console.log('[MainPage] Files selected:', files);
    
    // Converter File[] para o formato do contexto global
    const newFiles = files.map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random()}`,
      name: file.name,
      size: file.size,
      uploadedAt: new Date(),
      file,
      status: 'pending' as const,
      uploadProgress: 0,
      parseProgress: 0,
      validationProgress: 0,
      error: null,
      lastUpdated: new Date(),
    }));

    addFiles(newFiles);
  };

  const handleProcessNow = async () => {
    // Validações finais
    if (!selectedClientId) {
      alert('⚠️ Selecione um cliente antes de processar');
      return;
    }

    if (!credentialsValid) {
      alert('⚠️ Configure as credenciais antes de processar');
      return;
    }

    if (uploaded.length === 0) {
      alert('⚠️ Adicione arquivos XML antes de processar');
      return;
    }

    const CONCURRENCY = 10;
    let userAlertMessage: string | null = null;
    let userAlertType: 'success' | 'error' | null = null;

    try {
      startProcessing();
      console.log('[MainPage] Iniciando processamento de', uploaded.length, 'arquivos (concorrência:', CONCURRENCY, ')');
      let successCount = 0;
      const failedFiles: Array<{ name: string; error: string }> = [];
      let completed = 0;

      const processFile = async (fileData: typeof uploaded[number]) => {
        try {
          const content = await fileData.file.text();

          const uploadXMLFn = httpsCallable(functions, 'uploadXML');
          const uploadResponse = await uploadXMLFn({
            modelo: selectedModelo,
            fileName: fileData.name,
            content,
            tenantId: selectedClientId,
          });

          const uploadData = uploadResponse.data as { success: boolean; filePath: string };
          if (!uploadData.success || !uploadData.filePath) {
            throw new Error(`Falha no upload do arquivo ${fileData.name}`);
          }

          const processXMLManual = httpsCallable(functions, 'processXMLManual');
          await processXMLManual({
            tenantId: selectedClientId,
            modelo: selectedModelo,
            filePath: uploadData.filePath,
            environment,
            operacao: cteOperacao,
          });

          updateFileProgress(fileData.id, {
            status: 'success',
            uploadProgress: 100,
            parseProgress: 100,
            validationProgress: 100,
          });
          return { success: true as const };
        } catch (fileError: any) {
          const errorMessage = fileError.message || 'Erro desconhecido ao processar arquivo';
          updateFileProgress(fileData.id, { status: 'failed', error: errorMessage });
          return { success: false as const, name: fileData.name, error: errorMessage };
        } finally {
          completed++;
          setProgress('submission', Math.round((completed / uploaded.length) * 100));
        }
      };

      setProgressStage('submission');
      setProgress('submission', 0);

      // Processar em lotes de CONCURRENCY arquivos em paralelo
      for (let i = 0; i < uploaded.length; i += CONCURRENCY) {
        const batch = uploaded.slice(i, i + CONCURRENCY);
        const results = await Promise.all(batch.map(processFile));
        for (const r of results) {
          if (r.success) {
            successCount++;
          } else {
            failedFiles.push({ name: r.name, error: r.error });
          }
        }
      }

      const failedCount = failedFiles.length;
      if (failedCount === 0) {
        userAlertMessage = `✅ ${successCount} arquivo(s) processado(s) com sucesso! Veja a aba "Logs" para acompanhar o progresso.`;
        userAlertType = 'success';
      } else if (successCount === 0) {
        userAlertMessage = `❌ Nenhum arquivo foi processado. Primeiro erro: ${failedFiles[0].name} - ${failedFiles[0].error}`;
        userAlertType = 'error';
      } else {
        userAlertMessage = `⚠️ ${successCount} arquivo(s) processado(s) com sucesso e ${failedCount} falharam. Primeiro erro: ${failedFiles[0].name} - ${failedFiles[0].error}`;
        userAlertType = 'error';
      }
      
      // Atualizar logs após processamento (instantâneo, sem delay)
      console.log('[MainPage] ⏱️ Iniciando refresh dos logs...');
      const startTime = performance.now();
      await refreshLogs();
      const elapsed = performance.now() - startTime;
      console.log(`[MainPage] ✅ Logs atualizados em ${elapsed.toFixed(0)}ms`);
      
      // Limpa a sessão de upload para que o próximo envio comece do zero.
      clearFiles();
      setUploadPanelResetKey((prev) => prev + 1);
    } catch (error: any) {
      console.error('[MainPage] Erro ao processar:', error);
      userAlertMessage = `❌ Erro ao processar: ${error.message || 'Erro desconhecido'}`;
      userAlertType = 'error';
    } finally {
      setProgressStage(null);
      stopProcessing();

      if (userAlertMessage && userAlertType) {
        setProcessingResult(userAlertMessage, userAlertType);
      }
    }
  };

  const handleResultClose = () => {
    setProcessingResult(null, null);
  };

  return (
    <div className="mainpage-shell" style={{ padding: 'var(--density-card-padding)', maxWidth: '1200px', margin: '0 auto' }}>
      <ProcessingOverlay
        isProcessing={isProcessing}
        resultMessage={resultMessage}
        resultType={resultType}
        onClose={handleResultClose}
      />

      {!showIntegrationFlow && (
        <section className="integration-presentation reveal-section reveal-delay-2">
          <h2>Uma plataforma para integrar dados fiscais</h2>
          <p>
            Conversão dos dados de XML, validações, envio e acompanhamento operacional.
            Clique em <strong>Integracao</strong> no menu lateral para abrir o fluxo técnico completo.
          </p>
          <div className="integration-presentation-media" role="presentation">
            <img
              className="integration-process-image"
              src={homeProcessFlow}
              alt="Fluxo com os processos: Recepcao de XML, Conversao de dados e Entrega na Solucao fiscal"
              loading="lazy"
            />
          </div>
          <div className="integration-presentation-grid">
            <article>
              <h3>Validacao guiada</h3>
              <p>Checklist inteligente evita execução com pendências de cliente, credenciais e modelo.</p>
            </article>
            <article>
              <h3>Pipeline monitorado</h3>
              <p>Upload, conversão e submissão com feedback de status e trilha de auditoria.</p>
            </article>
            <article>
              <h3>Escala operacional</h3>
              <p>Preparado para uso contínuo com segregação por cliente e ambiente SBX/PRD.</p>
            </article>
          </div>
        </section>
      )}

      {showIntegrationFlow && (
        <>
          <section className="experience-hero reveal-section reveal-delay-1">
            <div>
              <h1>Integrador Fiscal Inteligente</h1>
              <p>
                Pipeline completo para NF-e e CT-e com validação contínua, processamento estruturado
                e rastreabilidade operacional em tempo real.
              </p>
            </div>
            <div className="experience-hero-stats" aria-label="Resumo da execução">
              <div className="experience-stat-card">
                <span className="experience-stat-label">Prontidão</span>
                <strong>{readyChecksCount}/4</strong>
              </div>
              <div className="experience-stat-card">
                <span className="experience-stat-label">Arquivos na fila</span>
                <strong>{uploaded.length}</strong>
              </div>
              <div className="experience-stat-card">
                <span className="experience-stat-label">Modelo ativo</span>
                <strong>{selectedModelo === '55' ? 'NF-e 55' : 'CT-e 57'}</strong>
              </div>
            </div>
          </section>

          {/* Pré-check Guiado */}
          <div className="reveal-section reveal-delay-2">
            <ReadinessChecklist />
          </div>

          {/* XML Upload Panel */}
          <div className="reveal-section reveal-delay-3">
            <XMLUploadPanel 
              key={uploadPanelResetKey}
              onFilesSelected={handleFilesSelected}
              isProcessing={isProcessing}
              isEnabled={true}
              selectedModelo={selectedModelo}
              cteOperacao={cteOperacao}
              enabledModels={enabledModels}
            />
          </div>

          {/* Seletor de Modelo */}
          <div className="reveal-section reveal-delay-4" style={{
            backgroundColor: 'white',
            border: '1px solid #e5e7eb',
            borderRadius: '8px',
            padding: 'var(--density-card-padding)',
            marginBottom: 'var(--density-section-margin)',
          }}>
            <h3 style={{
              margin: '0 0 16px 0',
              fontSize: '14px',
              fontWeight: '600',
              color: '#0f172a',
            }}>
              📄 Modelo/Operação Selecionado
            </h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
          {/* Modelo 55 */}
          <button
            onClick={() => setSelectedModelo('55')}
            disabled={!enabledModels.includes('55')}
            style={{
              padding: '12px',
              borderRadius: '6px',
              border: selectedModelo === '55' ? '2px solid #3b82f6' : '1px solid #e5e7eb',
              backgroundColor: selectedModelo === '55' ? '#dbeafe' : !enabledModels.includes('55') ? '#f3f4f6' : 'white',
              cursor: enabledModels.includes('55') ? 'pointer' : 'not-allowed',
              opacity: enabledModels.includes('55') ? 1 : 0.6,
              transition: 'all 0.2s',
              fontSize: '13px',
              fontWeight: '500',
              color: selectedModelo === '55' ? '#1e40af' : !enabledModels.includes('55') ? '#9ca3af' : '#374151',
            }}
          >
            📄 NF-e Modelo 55
            {!enabledModels.includes('55') && <div style={{ fontSize: '11px', marginTop: '4px', opacity: 0.7 }}>(Desabilitado)</div>}
          </button>

          {/* Modelo 57 */}
          <button
            onClick={() => {
              setSelectedModelo('57');
              // Se CTe 57 foi habilitado, resetar operação se necessário
              if (cteOperacao === null) {
                setCteOperacao(0); // Padrão: Entrada
              }
            }}
            disabled={!enabledModels.includes('57')}
            style={{
              padding: '12px',
              borderRadius: '6px',
              border: selectedModelo === '57' ? '2px solid #3b82f6' : '1px solid #e5e7eb',
              backgroundColor: selectedModelo === '57' ? '#dbeafe' : !enabledModels.includes('57') ? '#f3f4f6' : 'white',
              cursor: enabledModels.includes('57') ? 'pointer' : 'not-allowed',
              opacity: enabledModels.includes('57') ? 1 : 0.6,
              transition: 'all 0.2s',
              fontSize: '13px',
              fontWeight: '500',
              color: selectedModelo === '57' ? '#1e40af' : !enabledModels.includes('57') ? '#9ca3af' : '#374151',
            }}
          >
            🚚 CT-e Modelo 57
            {!enabledModels.includes('57') && <div style={{ fontSize: '11px', marginTop: '4px', opacity: 0.7 }}>(Desabilitado)</div>}
          </button>
        </div>

        {/* CTe Operacao (apenas se modelo 57) */}
        {selectedModelo === '57' && (
          <div>
            <label style={{
              display: 'block',
              fontSize: '13px',
              fontWeight: '500',
              color: '#374151',
              marginBottom: '8px',
            }}>
              Operação CTe
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <button
                onClick={() => setCteOperacao(0)}
                style={{
                  padding: '10px',
                  borderRadius: '6px',
                  border: cteOperacao === 0 ? '2px solid #10b981' : '1px solid #e5e7eb',
                  backgroundColor: cteOperacao === 0 ? '#d1fae5' : 'white',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  fontSize: '13px',
                  fontWeight: '500',
                  color: cteOperacao === 0 ? '#047857' : '#374151',
                }}
              >
                ⬇️ Entrada
              </button>
              <button
                onClick={() => setCteOperacao(1)}
                style={{
                  padding: '10px',
                  borderRadius: '6px',
                  border: cteOperacao === 1 ? '2px solid #10b981' : '1px solid #e5e7eb',
                  backgroundColor: cteOperacao === 1 ? '#d1fae5' : 'white',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  fontSize: '13px',
                  fontWeight: '500',
                  color: cteOperacao === 1 ? '#047857' : '#374151',
                }}
              >
                ⬆️ Saída
              </button>
            </div>
          </div>
        )}
          </div>

          {/* Botão Processar (desabilitado se checklist não passa) */}
          {uploaded.length > 0 && (
            <div className="reveal-section reveal-delay-5" style={{ marginBottom: 'var(--density-section-margin)' }}>
              <button
                onClick={handleProcessNow}
                disabled={!selectedClientId || !credentialsValid || isProcessing}
                aria-busy={isProcessing}
                title={processButtonTooltip}
                style={{
                  padding: 'var(--density-button-padding)',
                  backgroundColor: (!selectedClientId || !credentialsValid || isProcessing) ? '#9ca3af' : '#10b981',
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '14px',
                  fontWeight: '600',
                  cursor: (!selectedClientId || !credentialsValid || isProcessing) ? 'not-allowed' : 'pointer',
                  width: '100%',
                  opacity: (!selectedClientId || !credentialsValid || isProcessing) ? 0.6 : 1,
                  transition: 'all 0.2s',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                {isProcessing ? (
                  <>
                    <span
                      style={{
                        width: '14px',
                        height: '14px',
                        border: '2px solid rgba(255, 255, 255, 0.45)',
                        borderTopColor: '#ffffff',
                        borderRadius: '50%',
                        animation: 'spin 0.8s linear infinite',
                      }}
                    />
                    Processando...
                  </>
                ) : (
                  <>▶ Processar Agora</>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
