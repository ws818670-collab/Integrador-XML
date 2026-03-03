import { readXMLFile, isValidXML, detectXMLModelo, uploadXMLToStorage, processXMLManual } from '../services/xmlService';
import type { Client } from '../types/auth';
import type { Environment } from '../context/AppContext';
import type { XMLFile, BatchFileResult } from '../types/common';

export interface ProcessingConfig {
  maxFilesPerRun: number;
  delayMs: number;
}

export const DEFAULT_PROCESSING_CONFIG: ProcessingConfig = {
  maxFilesPerRun: 200,
  delayMs: 400,
};

interface ProcessFileParams {
  files: File[];
  tenantId: string;
  environment: Environment;
  credentials: { clientId: string; hasSecret?: boolean } | null;
  selectedClient: Client | undefined;
  selectedModelo: '55' | '57';
  cteOperacao: 0 | 1 | null;
  onLogMessage: (message: string) => void;
  onProgressChange: (stage: 'upload' | 'conversion' | 'submission' | 'confirmation', progress: number) => void;
  onBatchResultUpdate: (updater: (prev: BatchFileResult[]) => BatchFileResult[]) => void;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function validateAndPrepareFiles(
  files: File[],
  onLogMessage: (msg: string) => void
): Promise<Array<{ file: File; modelo: '55' | '57'; filePath: string }>> {
  const validFiles: Array<{ file: File; modelo: '55' | '57'; filePath: string }> = [];

  for (const file of files) {
    try {
      const content = await readXMLFile(file);
      if (!isValidXML(content)) {
        onLogMessage(`❌ XML inválido: ${file.name}`);
        continue;
      }

      const detectedModelo = detectXMLModelo(content);
      if (!detectedModelo) {
        onLogMessage(`❌ Não foi possível identificar o modelo (55/57): ${file.name}`);
        continue;
      }

      const filePath = await uploadXMLToStorage(content, file.name, detectedModelo, ''); // tenantId será adicionado no serviço
      onLogMessage(`✅ Arquivo enviado para: ${filePath}`);

      validFiles.push({ file, modelo: detectedModelo, filePath });
    } catch (error) {
      onLogMessage(`❌ Erro ao validar ${file.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return validFiles;
}

export async function processFiles(
  validFiles: Array<{ file: File; modelo: '55' | '57'; filePath: string }>,
  params: Omit<ProcessFileParams, 'files'>
): Promise<void> {
  const config = DEFAULT_PROCESSING_CONFIG;

  if (!params.credentials?.hasSecret) {
    throw new Error('Credenciais não configuradas. Configure e valide as credenciais primeiro.');
  }

  let filesToProcess = validFiles;
  if (validFiles.length > config.maxFilesPerRun) {
    const confirmed = window.confirm(
      `⚠️ Você selecionou ${validFiles.length} arquivos. ` +
      `Para manter o processamento organizado, o sistema vai processar ` +
      `${config.maxFilesPerRun} por vez.\n\nDeseja continuar com o primeiro lote?`
    );

    if (!confirmed) {
      throw new Error('Processamento cancelado pelo usuário');
    }

    filesToProcess = validFiles.slice(0, config.maxFilesPerRun);
    params.onLogMessage(
      `ℹ️ Processando lote de ${filesToProcess.length} arquivo(s) (de ${validFiles.length}).`
    );
  }

  params.onBatchResultUpdate(() =>
    filesToProcess.map((item) => ({
      fileName: item.file.name,
      modelo: item.modelo,
      status: 'pending' as const,
      correlationId: undefined,
      technicalLogs: [],
    }))
  );

  for (let index = 0; index < filesToProcess.length; index += 1) {
    const { file, modelo, filePath } = filesToProcess[index];
    const progressPerFile = Math.round((index / filesToProcess.length) * 100);

    // Atualizar progresso de conversão
    params.onProgressChange('conversion', Math.min(progressPerFile + 30, 90));

    params.onLogMessage(
      `\n📄 Enviando para processamento: ${file.name} (Modelo ${modelo})...`
    );
    params.onBatchResultUpdate((prev) =>
      prev.map((result, resultIndex) =>
        resultIndex === index ? { ...result, status: 'processing' as const } : result
      )
    );

    try {
      // Atualizar progresso de envio
      params.onProgressChange('submission', Math.min(progressPerFile + 50, 90));

      const resp = await processXMLManual(
        params.tenantId,
        filePath,
        modelo,
        params.environment,
        modelo === '57' ? params.cteOperacao ?? undefined : undefined,
        params.selectedClient?.name,
        params.selectedClient?.id
      );

      const logsArray = resp.logs
        ? typeof resp.logs === 'string'
          ? [resp.logs]
          : Array.isArray(resp.logs)
            ? resp.logs
            : []
        : [];

      if (logsArray.length > 0) {
        params.onLogMessage(logsArray.join('\n'));
      }

      if (resp.success) {
        params.onLogMessage(`✅ ${file.name} processado com sucesso!`);
        params.onBatchResultUpdate((prev) =>
          prev.map((result, resultIndex) =>
            resultIndex === index
              ? {
                  ...result,
                  status: 'success' as const,
                  correlationId: resp.correlationId,
                  message: 'Arquivo processado com sucesso na plataforma Avalara',
                  technicalLogs: logsArray,
                }
              : result
          )
        );
      } else {
        const errorMessage = resp.errors?.join('; ') || 'Erro ao processar arquivo';
        params.onLogMessage(`❌ Erro ao processar ${file.name}: ${errorMessage}`);
        params.onBatchResultUpdate((prev) =>
          prev.map((result, resultIndex) =>
            resultIndex === index
              ? {
                  ...result,
                  status: 'failed' as const,
                  correlationId: resp.correlationId,
                  message: errorMessage,
                  technicalLogs: logsArray,
                }
              : result
          )
        );
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      params.onLogMessage(`❌ ERRO ao processar ${file.name}: ${errorMessage}`);
      params.onBatchResultUpdate((prev) =>
        prev.map((result, resultIndex) =>
          resultIndex === index
            ? {
                ...result,
                status: 'failed' as const,
                correlationId: undefined,
                message: errorMessage,
                technicalLogs: [errorMessage],
              }
            : result
        )
      );
    }

    if (config.delayMs > 0 && index < filesToProcess.length - 1) {
      await wait(config.delayMs);
    }
  }

  // Atualizar progresso de confirmação
  params.onProgressChange('confirmation', 100);
}
