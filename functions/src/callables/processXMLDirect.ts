/**
 * processXMLDirect — converte XML→JSON e envia ao Avalara (Story 3.2)
 *
 * Suporta dois modos:
 * - Novo (Story 3.2): recebe { tenantId, logId } — lê log PENDING criado por uploadXML,
 *   faz download do XML do Storage, transita PENDING→PROCESSING→SENT
 * - Legado (backward compat): recebe { tenantId, xmlContent, modelo, environment } —
 *   cria seu próprio log e processa inline
 */

import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { XMLToJsonConverter } from '../services/xmlToJsonConverter';
import { StorageService } from '../services/storageService';
import { AvalaraFiscalService } from '../services/avalaraFiscalService';
import { IntegrationLogManager } from '../services/integrationLogManager';
import { requireTenantAccess, tenantDoc } from '../services/tenantAccess';
import { IdempotencyManager } from '../services/idempotencyManager';
import { AuditLogger } from '../services/auditLogger';
import { StateManager } from '../services/stateManager';
import TaskQueueManager from '../services/taskQueueManager';
import { XMLValidator } from '../services/xmlValidator';
import { CnpjTaxMapping } from '../services/xmlToJsonConverter';
import { enforceRateLimit } from '../services/rateLimiter';

const converter = new XMLToJsonConverter();
const logManager = new IntegrationLogManager();
const storageService = new StorageService();

export const processXMLDirect = functions.https.onCall(async (request) => {
  const logs: string[] = [];
  let logId: string | null = null;
  let tenantId: string | null = null;
  let userId: string | null = null;

  try {
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Autenticação necessária.');
    }

    userId = request.auth.uid;

    const {
      xmlContent: xmlContentInput,
      modelo: modeloInput,
      operacao,
      clientName,
      clientId,
      tenantId: tenantIdInput,
      environment: envInput,
      logId: existingLogId,
    } = request.data as {
      xmlContent?: string;
      modelo?: '55' | '57';
      operacao?: 0 | 1;
      clientName?: string;
      clientId?: string;
      tenantId?: string;
      environment?: 'sandbox' | 'production';
      logId?: string;
    };

    tenantId = tenantIdInput || clientId || null;
    if (!tenantId) {
      throw new functions.https.HttpsError('invalid-argument', 'tenantId é obrigatório.');
    }

    await requireTenantAccess(tenantId, request.auth);
    await enforceRateLimit({ action: 'processXMLDirect', uid: userId, maxCalls: 60, windowSeconds: 300 });

    // -----------------------------------------------------------------------
    // MODO NOVO (Story 3.2): logId fornecido — lê log PENDING do Firestore
    // -----------------------------------------------------------------------
    if (existingLogId) {
      logId = existingLogId;
      const logRef = tenantDoc(tenantId, 'integration_logs', logId);
      const logSnap = await logRef.get();

      if (!logSnap.exists) {
        throw new functions.https.HttpsError('not-found', 'Log de integração não encontrado.');
      }

      const logData = logSnap.data() as Record<string, any>;
      if (logData.status !== 'PENDING') {
        throw new functions.https.HttpsError(
          'failed-precondition',
          `Log não está no estado PENDING (status atual: ${logData.status}).`
        );
      }

      const xmlStoragePath: string = logData.xmlStoragePath || logData.fileName;
      const modelo: '55' | '57' = logData.model || logData.modelo;
      const environment: 'sandbox' | 'production' = logData.environment || envInput || 'sandbox';
      const xmlOperacao: 0 | 1 | undefined = operacao ?? logData.operacao;

      logs.push(`📄 Log existente lido: ${logId} (PENDING)`);

      // PENDING → PROCESSING
      await StateManager.transitionState(tenantId, logId, 'PROCESSING', 'Iniciando conversão XML');
      await AuditLogger.logStateTransition(
        tenantId, userId, logId, 'PENDING', 'PROCESSING', 'Iniciando conversão', request
      );
      logs.push(`✅ Transição PENDING → PROCESSING`);

      // Download XML do Storage
      const xmlContent = await storageService.getXML(xmlStoragePath);
      logs.push(`✅ XML baixado do Storage: ${xmlStoragePath}`);

      return await _convertAndSend({
        tenantId,
        logId,
        xmlContent,
        modelo,
        environment,
        operacao: xmlOperacao,
        clientName: clientName || logData.clientName,
        clientId: logData.clientId || clientId || tenantId,
        userId,
        request,
        logs,
      });
    }

    // -----------------------------------------------------------------------
    // MODO LEGADO: xmlContent enviado diretamente
    // -----------------------------------------------------------------------
    const xmlContent = xmlContentInput;
    const modelo = modeloInput;
    const environment = envInput;

    if (!xmlContent || !modelo) {
      throw new functions.https.HttpsError('invalid-argument', 'xmlContent e modelo são obrigatórios no modo legado.');
    }
    if (!environment) {
      throw new functions.https.HttpsError('invalid-argument', 'environment é obrigatório.');
    }

    // Validação rápida
    const quickValidation = XMLValidator.validateQuick(xmlContent, 10);
    if (!quickValidation.valid) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        `XML inválido: ${quickValidation.error || 'Erro na validação rápida'}`,
        { logs }
      );
    }

    // Idempotência
    const hash = IdempotencyManager.calculateHash(xmlContent, tenantId, modelo);
    const idempotency = await IdempotencyManager.checkIdempotency(tenantId, hash);
    if (idempotency.found && idempotency.data?.status === 'success') {
      await IdempotencyManager.incrementRetryCount(tenantId, hash);
      return {
        success: true,
        isIdempotent: true,
        integrationId: idempotency.data.result?.integrationId || idempotency.data.result,
        status: 'confirmed',
        message: 'XML já processado anteriormente com sucesso.',
        logs,
      };
    }

    // Criar log legado
    logId = await logManager.createLog(tenantId, `upload-modelo-${modelo}-${Date.now()}.xml`, modelo, 'PENDING', userId, { environment });
    await logManager.updateLog(tenantId, logId, { correlationId: logId, environment });

    // Validação estrutural completa
    const fullValidation = await XMLValidator.validate(xmlContent, modelo);
    if (!fullValidation.valid) {
      await StateManager.createIntegrationState(tenantId, logId, modelo);
      await StateManager.transitionWithError(tenantId, logId, 'FAILED', `Validação XML falhou: ${fullValidation.errors.join('; ')}`);
      await AuditLogger.logStateTransition(tenantId, userId, logId, 'PENDING', 'FAILED', 'Validação XML falhou', request);
      await logManager.updateLog(tenantId, logId, { status: 'failed', error: `Validação XML falhou: ${fullValidation.errors.join('; ')}` });
      throw new functions.https.HttpsError('invalid-argument', 'XML inválido: falhou na validação', { logs, errors: fullValidation.errors });
    }

    // Criar estado PENDING → PROCESSING
    await StateManager.createIntegrationState(tenantId, logId, modelo);
    await StateManager.transitionState(tenantId, logId, 'PROCESSING', 'Iniciando processamento');
    await AuditLogger.logStateTransition(tenantId, userId, logId, 'PENDING', 'PROCESSING', 'Iniciando', request);

    return await _convertAndSend({
      tenantId,
      logId,
      xmlContent,
      modelo,
      environment,
      operacao,
      clientName,
      clientId,
      userId,
      request,
      logs,
    });

  } catch (error: any) {
    const errorMsg = error.response?.data
      ? JSON.stringify(error.response.data)
      : error.message || String(error);

    if (logId && tenantId && userId) {
      const currentState = await StateManager.getState(tenantId, logId);
      const fromState = currentState?.currentState || 'PROCESSING';
      await StateManager.transitionWithError(tenantId, logId, 'FAILED', errorMsg, { statusCode: error.response?.status });
      await AuditLogger.logStateTransition(tenantId, userId, logId, fromState, 'FAILED', errorMsg, request);
      await logManager.updateLog(tenantId, logId, { status: 'failed', error: errorMsg });
    }

    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', `Falha ao processar: ${errorMsg}`, { logs });
  }
});

// ---------------------------------------------------------------------------
// Função auxiliar: conversão + envio ao Avalara + enfileiramento de polling
// ---------------------------------------------------------------------------
async function _convertAndSend(params: {
  tenantId: string;
  logId: string;
  xmlContent: string;
  modelo: '55' | '57';
  environment: 'sandbox' | 'production';
  operacao?: 0 | 1;
  clientName?: string;
  clientId?: string;
  userId: string;
  request: any;
  logs: string[];
}): Promise<Record<string, unknown>> {
  const { tenantId, logId, xmlContent, modelo, environment, operacao, clientName, clientId, userId, request, logs } = params;

  // 1. Carregar mapeamentos CNPJ do Firestore (taxComplianceCompanies)
  let cnpjMappings: CnpjTaxMapping[] = [];
  try {
    const tenantSnap = await admin.firestore().collection('tenants').doc(tenantId).get();
    const raw = tenantSnap.data()?.taxComplianceCompanies;
    if (Array.isArray(raw)) {
      cnpjMappings = raw.map((item: any) => ({
        cnpj: String(item?.cnpj || '').replace(/\D/g, ''),
        sandbox: {
          codigoEmpresa: String(item?.sandbox?.codigoEmpresa || ''),
          codigoContribuinte: String(item?.sandbox?.codigoContribuinte || ''),
        },
        production: {
          codigoEmpresa: String(item?.production?.codigoEmpresa || ''),
          codigoContribuinte: String(item?.production?.codigoContribuinte || ''),
        },
      })).filter((m: CnpjTaxMapping) => m.cnpj);
      logs.push(`✅ ${cnpjMappings.length} mapeamento(s) CNPJ carregados do Firestore`);
    }
  } catch (e) {
    logs.push(`⚠️ Não foi possível carregar taxComplianceCompanies: ${e instanceof Error ? e.message : String(e)}`);
  }

  // 2. Converter XML → JSON
  logs.push(`🔄 Convertendo XML para JSON (Modelo ${modelo})...`);
  const jsonDocument = modelo === '55'
    ? await converter.convertNFe55(xmlContent, { clientName, clientId, environment, cnpjMappings })
    : await converter.convertCTe57(xmlContent, { operacao, clientName, clientId, environment, cnpjMappings });

  logs.push(`✅ Conversão concluída`);

  // 3. Extrair campos fiscais do XML para salvar no log
  const chaveMatch = xmlContent.match(/\bNFe(\d{44})\b|\bCTe(\d{44})\b|<chNFe>(\d{44})<\/chNFe>|<chCTe>(\d{44})<\/chCTe>|Id="(?:NFe|CTe)(\d{44})"/);
  const chaveAcesso = chaveMatch ? (chaveMatch[1] || chaveMatch[2] || chaveMatch[3] || chaveMatch[4] || chaveMatch[5] || '') : '';
  const numeroMatch = xmlContent.match(/<nNF>(\d+)<\/nNF>|<nCT>(\d+)<\/nCT>/);
  const numero = numeroMatch ? (numeroMatch[1] || numeroMatch[2] || '') : '';
  const serieMatch = xmlContent.match(/<serie>(\d+)<\/serie>/);
  const serie = serieMatch ? serieMatch[1] : '';

  // 4. Salvar JSON em Storage
  const timestamp = Date.now();
  const jsonStoragePath = `${tenantId}/nfe-${modelo}/json-enviados/${logId}_${timestamp}.json`;
  try {
    await storageService.saveJSON(jsonStoragePath, JSON.stringify(jsonDocument, null, 2), tenantId);
    logs.push(`💾 JSON salvo: ${jsonStoragePath}`);
  } catch (saveErr) {
    logs.push(`⚠️ Não foi possível salvar JSON: ${saveErr instanceof Error ? saveErr.message : String(saveErr)}`);
  }

  // 5. Enviar ao Avalara
  logs.push(`🚀 Enviando para Avalara (${environment.toUpperCase()})...`);
  const { avalaraDocumentId, rawResponse } = await AvalaraFiscalService.send(tenantId, environment, jsonDocument as Record<string, unknown>);
  logs.push(`✅ Avalara respondeu: ${avalaraDocumentId}`);

  // 6. PROCESSING → SENT
  await StateManager.transitionState(tenantId, logId, 'SENT', 'XML enviado para Avalara');
  await AuditLogger.logStateTransition(tenantId, userId, logId, 'PROCESSING', 'SENT', 'XML enviado', request);
  await StateManager.setAvalaraId(tenantId, logId, avalaraDocumentId);

  // 7. Atualizar log com avalaraDocumentId, jsonStoragePath, campos fiscais
  await logManager.updateLog(tenantId, logId, {
    status: 'pending',
    integrationId: avalaraDocumentId,
    jsonStoragePath,
    jsonFileName: jsonStoragePath,
    ...(chaveAcesso && { chaveAcesso }),
    ...(numero && { numero }),
    ...(serie && { serie }),
  } as any);

  // 6. Enfileirar polling assíncrono (Story 3.3)
  let pollingScheduled = false;
  try {
    await TaskQueueManager.enqueuePollingTask(tenantId, logId, modelo, undefined, 1);
    pollingScheduled = true;
    logs.push(`⏳ Polling assíncrono enfileirado`);
  } catch (enqueueErr: any) {
    logs.push(`⚠️ Não foi possível enfileirar polling: ${enqueueErr.message || String(enqueueErr)}`);
  }

  return {
    success: true,
    integrationId: avalaraDocumentId,
    logId,
    status: 'pending_polling',
    message: pollingScheduled
      ? 'XML enviado com sucesso. A confirmação será atualizada automaticamente.'
      : 'XML enviado com sucesso, mas polling não foi agendado. Use a consulta manual para verificar.',
    logs,
    jsonStoragePath,
  };
}
