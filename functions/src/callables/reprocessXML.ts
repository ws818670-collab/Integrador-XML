/**
 * reprocessXML — reprocessamento manual de integrações com falha (Story 3.4)
 *
 * Aceita { tenantId, logId }. Verifica que o log está em FAILED/rejected,
 * incrementa retryCount, reseta o estado (FAILED→RETRYING→PROCESSING) e
 * reutiliza o mesmo pipeline de conversão + envio da Story 3.2.
 */

import * as admin from 'firebase-admin';
import * as functions from 'firebase-functions';
import { XMLToJsonConverter, CnpjTaxMapping } from '../services/xmlToJsonConverter';
import { StorageService } from '../services/storageService';
import { AvalaraFiscalService } from '../services/avalaraFiscalService';
import { IntegrationLogManager } from '../services/integrationLogManager';
import { requireTenantAccess, tenantDoc } from '../services/tenantAccess';
import { AuditLogger } from '../services/auditLogger';
import { StateManager } from '../services/stateManager';
import TaskQueueManager from '../services/taskQueueManager';
import { enforceRateLimit } from '../services/rateLimiter';

const converter = new XMLToJsonConverter();
const logManager = new IntegrationLogManager();
const storageService = new StorageService();

// Status que indicam documento já integrado ou em processamento (lowercase — normalizar input antes de checar)
const BLOCKED_STATUSES = new Set(['pending', 'processing', 'sent', 'confirmed', 'retrying']);

// Status que permitem reprocessamento
const REPROCESSABLE_STATUSES = new Set(['failed', 'rejected']);

export const reprocessXML = functions.https.onCall(async (request) => {
  if (!request.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Autenticação necessária.');
  }

  const { tenantId, logId } = request.data as { tenantId?: string; logId?: string };

  if (!tenantId || !logId) {
    throw new functions.https.HttpsError('invalid-argument', 'tenantId e logId são obrigatórios.');
  }

  await requireTenantAccess(tenantId, request.auth);

  const userId = request.auth.uid;
  await enforceRateLimit({ action: 'reprocessXML', uid: userId, maxCalls: 30, windowSeconds: 300 });

  const logs: string[] = [];

  // Ler log
  const logRef = tenantDoc(tenantId, 'integration_logs', logId);
  const logSnap = await logRef.get();

  if (!logSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'Log de integração não encontrado.');
  }

  const logData = logSnap.data() as Record<string, any>;
  const currentStatus: string = logData.status || '';
  const normalizedStatus = currentStatus.toLowerCase();

  // Verificar estado
  if (BLOCKED_STATUSES.has(normalizedStatus)) {
    throw new functions.https.HttpsError(
      'failed-precondition',
      'Documento já está em processamento ou foi integrado com sucesso.'
    );
  }

  if (!REPROCESSABLE_STATUSES.has(normalizedStatus)) {
    throw new functions.https.HttpsError(
      'failed-precondition',
      `Estado '${currentStatus}' não permite reprocessamento.`
    );
  }

  const modelo: '55' | '57' = logData.model || logData.modelo || '55';
  const environment: 'sandbox' | 'production' = logData.environment || 'sandbox';
  const xmlStoragePath: string = logData.xmlStoragePath || logData.fileName;
  const newRetryCount: number = (logData.retryCount || 0) + 1;
  const clientName: string | undefined = logData.clientName;
  const clientId: string | undefined = logData.clientId || tenantId;

  // Carregar mapeamentos CNPJ do Firestore (taxComplianceCompanies)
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

  logs.push(`♻️ Reprocessamento manual — logId=${logId} retryCount=${newRetryCount}`);

  try {
    // Incrementar retryCount no log
    await logManager.updateLog(tenantId, logId, { retryCount: newRetryCount });

    // FAILED → RETRYING
    await StateManager.transitionState(tenantId, logId, 'RETRYING', `Retry manual #${newRetryCount}`);
    await AuditLogger.logStateTransition(tenantId, userId, logId, currentStatus.toUpperCase(), 'RETRYING', `Reprocessamento manual #${newRetryCount}`, request);
    logs.push(`✅ FAILED → RETRYING`);

    // RETRYING → PROCESSING
    await StateManager.transitionState(tenantId, logId, 'PROCESSING', 'Iniciando reprocessamento');
    await AuditLogger.logStateTransition(tenantId, userId, logId, 'RETRYING', 'PROCESSING', 'Iniciando reprocessamento', request);
    logs.push(`✅ RETRYING → PROCESSING`);

    // Atualizar status do log para pending (compat frontend)
    await logManager.updateLog(tenantId, logId, { status: 'pending', error: undefined } as any);

    // Download do XML do Storage
    const xmlContent = await storageService.getXML(xmlStoragePath);
    logs.push(`✅ XML baixado: ${xmlStoragePath}`);

    // Conversão XML → JSON
    logs.push(`🔄 Convertendo XML (Modelo ${modelo})...`);
    const rawOperacao = logData.operacao;
    const operacao: 0 | 1 | undefined = rawOperacao === 0 ? 0 : rawOperacao === 1 ? 1 : undefined;
    const jsonDocument = modelo === '55'
      ? await converter.convertNFe55(xmlContent, { clientName, clientId, environment, cnpjMappings })
      : await converter.convertCTe57(xmlContent, { operacao, clientName, clientId, environment, cnpjMappings });

    logs.push(`✅ Conversão concluída`);

    // Salvar JSON no Storage
    const timestamp = Date.now();
    const jsonStoragePath = `${tenantId}/nfe-${modelo}/json-enviados/${logId}_retry${newRetryCount}_${timestamp}.json`;
    try {
      await storageService.saveJSON(jsonStoragePath, JSON.stringify(jsonDocument, null, 2), tenantId);
      logs.push(`💾 JSON salvo: ${jsonStoragePath}`);
    } catch (saveErr) {
      logs.push(`⚠️ Não foi possível salvar JSON: ${saveErr instanceof Error ? saveErr.message : String(saveErr)}`);
    }

    // Enviar ao Avalara
    logs.push(`🚀 Enviando para Avalara (${environment.toUpperCase()})...`);
    const { avalaraDocumentId } = await AvalaraFiscalService.send(tenantId, environment, jsonDocument as Record<string, unknown>);
    logs.push(`✅ Avalara respondeu: ${avalaraDocumentId}`);

    // PROCESSING → SENT
    await StateManager.transitionState(tenantId, logId, 'SENT', 'Reprocessamento enviado ao Avalara');
    await AuditLogger.logStateTransition(tenantId, userId, logId, 'PROCESSING', 'SENT', 'Reprocessamento enviado', request);
    await StateManager.setAvalaraId(tenantId, logId, avalaraDocumentId);

    // Atualizar log com resultado
    await logManager.updateLog(tenantId, logId, {
      status: 'pending',
      integrationId: avalaraDocumentId,
      jsonStoragePath,
      retryCount: newRetryCount,
    } as any);

    // Enfileirar polling
    let pollingScheduled = false;
    try {
      await TaskQueueManager.enqueuePollingTask(tenantId, logId, modelo, undefined, 1);
      pollingScheduled = true;
      logs.push(`⏳ Polling enfileirado`);
    } catch (enqueueErr: any) {
      logs.push(`⚠️ Polling não agendado: ${enqueueErr.message || String(enqueueErr)}`);
    }

    return {
      success: true,
      integrationId: avalaraDocumentId,
      logId,
      retryCount: newRetryCount,
      status: 'pending_polling',
      message: pollingScheduled
        ? 'Reprocessamento enviado com sucesso. A confirmação será atualizada automaticamente.'
        : 'Reprocessamento enviado, mas polling não foi agendado. Use a consulta manual.',
      logs,
    };

  } catch (error: any) {
    const errorMsg = error.response?.data
      ? JSON.stringify(error.response.data)
      : error.message || String(error);

    // PROCESSING → FAILED
    try {
      await StateManager.transitionWithError(tenantId, logId, 'FAILED', errorMsg);
      await AuditLogger.logStateTransition(tenantId, userId, logId, 'PROCESSING', 'FAILED', errorMsg, request);
      await logManager.updateLog(tenantId, logId, { status: 'failed', error: errorMsg });
    } catch (e) {
      console.error('reprocessXML: erro ao marcar FAILED:', e);
    }

    if (error instanceof functions.https.HttpsError) throw error;
    throw new functions.https.HttpsError('internal', `Falha ao reprocessar: ${errorMsg}`, { logs });
  }
});
