import { ReadinessChecklist } from '../components/ReadinessChecklist';
import { UploadQueue } from '../components/UploadQueue';
import { SimpleProgressFeedback } from '../components/SimpleProgressFeedback';
import { XMLUploadPanel } from '../components/XMLUploadPanel';
import { useProcessing, useFiles, useClients, useCredentials, useLogs } from '../context';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase-config';
import { useState } from 'react';

/**
 * MainPage: Página principal com upload e processamento de arquivos
 * Deep link: /
 * Inclui: checklist, upload queue, timeline de processamento
 */
export function MainPage() {
  const [uploadPanelResetKey, setUploadPanelResetKey] = useState(0);
  const { isProcessing, startProcessing, stopProcessing, setProgressStage, setProgress } = useProcessing();
  const { uploaded, addFiles, selectedModelo, cteOperacao, clearFiles, updateFileProgress, setCteOperacao, setSelectedModelo } = useFiles();
  const { selectedClientId, clients } = useClients();
  const { validated: credentialsValid, environment } = useCredentials();
  const { refreshLogs } = useLogs();

  // Obter modelos habilitados do cliente selecionado
  const selectedClient = clients.find(c => c.id === selectedClientId);
  const enabledModels = selectedClient?.enabledModels || ['55', '57'];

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

    try {
      startProcessing();
      console.log('[MainPage] Iniciando processamento de', uploaded.length, 'arquivos');
      let successCount = 0;
      const failedFiles: Array<{ name: string; error: string }> = [];

      // Para cada arquivo: upload + processamento
      for (const fileData of uploaded) {
        console.log('[MainPage] Processando arquivo:', fileData.name);
        
        try {
          // 1. UPLOAD
          setProgressStage('upload');
          setProgress('upload', 0);
          
          // 1. Ler conteúdo do arquivo
          const content = await fileData.file.text();
          
          // 2. Upload para Storage
          const uploadXML = httpsCallable(functions, 'uploadXML');
          const uploadResponse = await uploadXML({
            modelo: selectedModelo,
            fileName: fileData.name,
            content: content,
            tenantId: selectedClientId,
          });

          const uploadData = uploadResponse.data as { success: boolean; filePath: string };
          
          if (!uploadData.success || !uploadData.filePath) {
            throw new Error(`Falha no upload do arquivo ${fileData.name}`);
          }

          setProgress('upload', 100);
          console.log('[MainPage] Upload concluído, filePath:', uploadData.filePath);

          // 2. CONVERSÃO/PROCESSAMENTO XML
          setProgressStage('conversion');
          setProgress('conversion', 0);

          // 3. Processar XML
          const processXMLManual = httpsCallable(functions, 'processXMLManual');
          const processResponse = await processXMLManual({
            tenantId: selectedClientId,
            modelo: selectedModelo,
            filePath: uploadData.filePath,
            environment,
            operacao: cteOperacao,
          });

          setProgress('conversion', 100);
          console.log('[MainPage] Processamento concluído para:', fileData.name, processResponse.data);
          
          // 3. SUBMISSÃO
          setProgressStage('submission');
          setProgress('submission', 0);
          
          // Simular submissão (já foi feita no processXMLManual)
          setProgress('submission', 100);
          
          // 4. CONFIRMAÇÃO
          setProgressStage('confirmation');
          setProgress('confirmation', 0);
          
          // 5. Marcar arquivo como sucesso
          updateFileProgress(fileData.id, {
            status: 'success',
            uploadProgress: 100,
            parseProgress: 100,
            validationProgress: 100,
          });
          
          console.log('[MainPage] ✅ Arquivo marcado como SUCCESS:', { id: fileData.id, name: fileData.name });
          setProgress('confirmation', 100);
          successCount += 1;
        } catch (fileError: any) {
          console.error('[MainPage] Erro ao processar arquivo:', fileData.name, fileError);
          const errorMessage = fileError.message || 'Erro desconhecido ao processar arquivo';
          
          // Marcar arquivo como falha
          updateFileProgress(fileData.id, {
            status: 'failed',
            error: errorMessage,
          });

          failedFiles.push({
            name: fileData.name,
            error: errorMessage,
          });
        }
      }

      const failedCount = failedFiles.length;
      if (failedCount === 0) {
        alert(`✅ ${successCount} arquivo(s) processado(s) com sucesso! Veja a aba "Logs" para acompanhar o progresso.`);
      } else if (successCount === 0) {
        alert(`❌ Nenhum arquivo foi processado. Primeiro erro: ${failedFiles[0].name} - ${failedFiles[0].error}`);
      } else {
        alert(`⚠️ ${successCount} arquivo(s) processado(s) com sucesso e ${failedCount} falharam. Primeiro erro: ${failedFiles[0].name} - ${failedFiles[0].error}`);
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
      setProgressStage(null);
    } catch (error: any) {
      console.error('[MainPage] Erro ao processar:', error);
      alert(`❌ Erro ao processar: ${error.message || 'Erro desconhecido'}`);
      setProgressStage(null);
    } finally {
      stopProcessing();
    }
  };

  return (
    <div style={{ padding: 'var(--density-card-padding)', maxWidth: '1200px', margin: '0 auto' }}>
      <h1>🔌 Sistema de Integração Fiscal</h1>
      <p>Processamento de NF-e e CTe com validação Avalara</p>
      
      {/* Pré-check Guiado */}
      <ReadinessChecklist />

      {/* Feedback de Processamento Simples */}
      <SimpleProgressFeedback />

      {/* XML Upload Panel */}
      <XMLUploadPanel 
        key={uploadPanelResetKey}
        onFilesSelected={handleFilesSelected}
        isProcessing={isProcessing}
        isEnabled={true}
        selectedModelo={selectedModelo}
        cteOperacao={cteOperacao}
        enabledModels={enabledModels}
      />

      {/* Seletor de Modelo */}
      <div style={{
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
      {uploaded.length > 0 && !isProcessing && (
        <div style={{ marginBottom: 'var(--density-section-margin)' }}>
          <button
            onClick={handleProcessNow}
            disabled={!selectedClientId || !credentialsValid}
            style={{
              padding: 'var(--density-button-padding)',
              backgroundColor: (!selectedClientId || !credentialsValid) ? '#9ca3af' : '#10b981',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              fontSize: '14px',
              fontWeight: '600',
              cursor: (!selectedClientId || !credentialsValid) ? 'not-allowed' : 'pointer',
              width: '100%',
              opacity: (!selectedClientId || !credentialsValid) ? 0.6 : 1,
              transition: 'all 0.2s',
            }}
          >
            ▶ Processar Agora
          </button>
        </div>
      )}
    </div>
  );
}
