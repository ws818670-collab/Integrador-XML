/**
 * Cloud Function handler para processar polling assíncrono
 * Chamada por Cloud Tasks com retry exponencial
 * Created: 2026-02-12
 */

import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import axios from 'axios';
import TaskQueueManager from '../services/taskQueueManager';
import { StateManager } from '../services/stateManager';
import { AuditLogger } from '../services/auditLogger';
import { IntegrationLogManager } from '../services/integrationLogManager';
import { tenantCollection, tenantDoc } from '../services/tenantAccess';

const logManager = new IntegrationLogManager();
const maxPollingAttempts = 5;

async function appendProcessLog(
  tenantId: string,
  integrationId: string,
  message: string,
  status?: 'pending' | 'processing' | 'success' | 'failed'
): Promise<void> {
  const updatePayload: Record<string, unknown> = {
    processLogs: admin.firestore.FieldValue.arrayUnion(message),
    updatedAt: new Date(),
  };

  if (status) {
    updatePayload.status = status;
  }

  await tenantCollection(tenantId, 'integration_logs').doc(integrationId).update(updatePayload);
}

function isTransientPollingError(statusCode?: number): boolean {
  if (!statusCode) {
    return true;
  }

  return statusCode === 204 || statusCode === 408 || statusCode === 429 || statusCode >= 500;
}

async function reenqueueOrFail(
  tenantId: string,
  integrationId: string,
  modelo: '55' | '57',
  attempt: number,
  pendingMessage: string,
  finalManualMessage: string
): Promise<{ requeued: boolean; nextAttempt?: number; manualRequired?: boolean }> {
  if (attempt < maxPollingAttempts) {
    const reenqueued = await TaskQueueManager.enqueueRetry(
      tenantId,
      integrationId,
      modelo,
      attempt,
      pendingMessage
    );

    if (reenqueued) {
      await appendProcessLog(tenantId, integrationId, pendingMessage, 'pending');
      return { requeued: true, nextAttempt: attempt + 1 };
    }
  }

  await appendProcessLog(
    tenantId,
    integrationId,
    `🛑 Consulta automática encerrada após ${maxPollingAttempts} tentativas. ${finalManualMessage}`,
    'pending'
  );

  return { requeued: false, manualRequired: true };
}

/**
 * processPollingTask - HTTP Cloud Function chamada por Cloud Tasks
 * Responsável pelo polling assíncrono contra API Avalara
 */
export const processPollingTask = functions.https.onRequest(async (req, res) => {
  // Validar que é requisição de Cloud Tasks
  if (req.method !== 'POST') {
    res.status(405).send('Method Not Allowed');
    return;
  }

  try {
    // Cloud Tasks envia JSON no body para httpRequest; manter compatibilidade com formato Pub/Sub.
    let payload: any;

    if (req.body?.message?.data) {
      payload = JSON.parse(Buffer.from(req.body.message.data, 'base64').toString('utf8'));
    } else if (typeof req.body === 'string') {
      payload = JSON.parse(req.body);
    } else if (Buffer.isBuffer(req.body)) {
      payload = JSON.parse(req.body.toString('utf8'));
    } else {
      payload = req.body;
    }

    const { tenantId, integrationId, modelo, attempt } = payload as {
      tenantId: string;
      integrationId: string;
      modelo: '55' | '57';
      attempt: number;
    };

    console.log(
      `🔄 [Polling] Iniciando polling para integração ${integrationId} (tentativa ${attempt}/${maxPollingAttempts})`
    );

    // Recuperar credenciais e informações de integração
    const logDoc = await tenantCollection(tenantId, 'integration_logs').doc(integrationId).get();
    if (!logDoc.exists) {
      console.error(`❌ Log não encontrado: ${integrationId}`);
      res.status(404).send('Integration log not found');
      return;
    }

    const logData = logDoc.data() as any;
    const avalaraId = logData.avalaraId || logData.integrationId;
    const environment = logData.environment || 'sandbox';
    const userId = logData.userId || 'system';

    if (!avalaraId) {
      console.error(`❌ Avalara ID não encontrado para ${integrationId}`);
      res.status(400).send('Avalara ID not found');
      return;
    }

    // Atualizar estado para PROCESSING
    await StateManager.transitionState(
      tenantId,
      integrationId,
      'PROCESSING',
      `Polling em progresso (tentativa ${attempt}/${maxPollingAttempts})`
    );

    // Recuperar credenciais
    const credDoc = await tenantDoc(tenantId, 'credentials', environment).get();
    if (!credDoc.exists) {
      throw new Error('❌ Credenciais não encontradas');
    }

    const credentials = credDoc.data() as {
      clientId: string;
      clientSecret: string;
      environment: 'sandbox' | 'production';
    };

    // Autenticar com Avalara
    const authEndpoint = credentials.environment === 'sandbox'
      ? 'https://api-gateway.sandbox.avalarabrasil.com.br/oauth/token'
      : 'https://api-gateway.avalarabrasil.com.br/oauth/token';

    const authResponse = await axios.post(
      authEndpoint,
      new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );

    const accessToken = authResponse.data.access_token;

    // Fazer polling
    const pollingEndpoint = credentials.environment === 'sandbox'
      ? `https://api-taxcompliance.sandbox.avalarabrasil.com.br/v2/integration/${avalaraId}`
      : `https://api-taxcompliance.avalarabrasil.com.br/v2/integration/${avalaraId}`;

    const pollingResponse = await axios.get(pollingEndpoint, {
      validateStatus: (status) => (status >= 200 && status < 300) || status === 204,
      headers: { 'Authorization': `Bearer ${accessToken}` }
    });

    if (pollingResponse.status === 204 || !pollingResponse.data) {
      const pendingMessage = 'API retornou 204 No Content (documento ainda sem retorno final)';
      const retryResult = await reenqueueOrFail(
        tenantId,
        integrationId,
        modelo,
        attempt,
        pendingMessage,
        `Use a consulta manual para verificar novamente o retorno 204.`
      );

      if (retryResult.requeued) {
        res.status(202).json({
          success: true,
          message: 'Requeued due to 204 No Content',
          status: 'PENDING',
          attempt,
          nextAttempt: retryResult.nextAttempt
        });
      } else {
        res.status(200).json({
          success: true,
          message: 'Automatic polling finished. Manual check required.',
          status: 'MANUAL_REQUIRED',
          attempt,
          manualRequired: true
        });
      }
      return;
    }

    const effectiveHttpStatus = Number(pollingResponse.data?.httpStatusCode || pollingResponse.status || 200);
    const status = String(
      pollingResponse.data?.status
      || pollingResponse.data?.integrationStatus
      || (effectiveHttpStatus >= 400 ? 'REJECTED' : 'CONFIRMED')
    ).toUpperCase();

    console.log(`📊 Status Avalara: ${status}`);

    // Processar resposta
    if (status === 'CONFIRMED' || status === 'APROVED') {
      // ✅ Sucesso: documento confirmado
      console.log(`✅ Documento confirmado: ${integrationId}`);

      // Transicionar para CONFIRMED
      await StateManager.transitionState(
        tenantId,
        integrationId,
        'CONFIRMED',
        `Integração confirmada pela Avalara após ${attempt} polling(s)`
      );
      await AuditLogger.logStateTransition(
        tenantId,
        userId,
        integrationId,
        'PROCESSING',
        'CONFIRMED',
        `Confirmado após ${attempt} tentativas`,
        { headers: req.headers } as any
      );

      // Atualizar log
      await logManager.updateLog(tenantId, integrationId, {
        status: 'success',
        processLogs: [`✅ Confirmado após ${attempt} polling attempts`, `Status: ${status}`]
      });

      res.status(200).json({
        success: true,
        message: 'Document confirmed',
        status,
        attempt
      });
    } else if (status === 'REJECTED' || status === 'DENIED') {
      // ❌ Falha: documento rejeitado
      console.error(`❌ Documento rejeitado: ${integrationId}`);

      const details = (() => {
        const errorsObj = pollingResponse.data?.result?.errors;
        if (errorsObj && typeof errorsObj === 'object' && Object.keys(errorsObj).length > 0) {
          return Object.entries(errorsObj)
            .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join('; ') : String(msgs)}`)
            .join(' | ');
        }
        return pollingResponse.data?.result?.title
          || pollingResponse.data?.message
          || pollingResponse.data?.details
          || 'Sem detalhes';
      })();
      const errorMessage = `Documento rejeitado pela Avalara: ${details}`;

      // Transicionar para FAILED
      await StateManager.transitionWithError(
        tenantId,
        integrationId,
        'FAILED',
        errorMessage,
        { status, avalaraResponse: pollingResponse.data }
      );
      await AuditLogger.logStateTransition(
        tenantId,
        userId,
        integrationId,
        'PROCESSING',
        'FAILED',
        errorMessage,
        { headers: req.headers } as any
      );

      // Atualizar log
      await logManager.updateLog(tenantId, integrationId, {
        status: 'failed',
        error: errorMessage,
        processLogs: [`❌ Documento rejeitado após ${attempt} polling attempts`, `Status: ${status}`]
      });

      res.status(400).json({
        success: false,
        message: 'Document rejected',
        error: errorMessage,
        attempt
      });
    } else if (status === 'PENDING' || status === 'PROCESSING') {
      // ⏳ Ainda processando: reenfileirar se não exceder tentativas
      console.log(`⏳ Documento ainda processando, reenfileirando... (${attempt}/${maxPollingAttempts})`);
      const retryResult = await reenqueueOrFail(
        tenantId,
        integrationId,
        modelo,
        attempt,
        'Ainda em processamento na Avalara',
        'Use a consulta manual para verificar o status final da integração.'
      );

      if (retryResult.requeued) {
        res.status(202).json({
          success: true,
          message: 'Requeued for polling',
          status,
          attempt,
          nextAttempt: retryResult.nextAttempt
        });
      } else {
        res.status(200).json({
          success: true,
          message: 'Automatic polling finished. Manual check required.',
          status: 'MANUAL_REQUIRED',
          attempt,
          manualRequired: true
        });
      }
    } else {
      // Status desconhecido
      console.warn(`⚠️  Status desconhecido da Avalara: ${status}`);

      const retryResult = await reenqueueOrFail(
        tenantId,
        integrationId,
        modelo,
        attempt,
        `Status desconhecido recebido: ${status}`,
        'Use a consulta manual para verificar o status final da integração.'
      );

      if (retryResult.requeued) {
        res.status(202).json({
          success: true,
          message: 'Requeued due to unknown status',
          status,
          attempt,
          nextAttempt: retryResult.nextAttempt
        });
      } else {
        res.status(200).json({
          success: true,
          message: 'Automatic polling finished. Manual check required.',
          status: 'MANUAL_REQUIRED',
          attempt,
          manualRequired: true,
          unknownStatus: status
        });
      }
    }
  } catch (error: any) {
    console.error('❌ Erro ao processar polling task:', error.message);

    try {
      const payload = JSON.parse(
        Buffer.from((req.body.message?.data || ''), 'base64').toString() || req.body
      );
      const { tenantId, integrationId, modelo, attempt } = payload as {
        tenantId: string;
        integrationId: string;
        modelo: '55' | '57';
        attempt: number;
      };

      const statusCode = error?.response?.status as number | undefined;
      if (tenantId && integrationId && modelo && attempt && isTransientPollingError(statusCode)) {
        const errorDetail = statusCode
          ? `Erro transitório HTTP ${statusCode} no polling`
          : `Erro transitório no polling: ${error.message}`;

        const retryResult = await reenqueueOrFail(
          tenantId,
          integrationId,
          modelo,
          attempt,
          errorDetail,
          'Use a consulta manual para tentar novamente após erro transitório.'
        );

        if (retryResult.requeued) {
          res.status(202).json({
            success: true,
            message: 'Transient polling error. Requeued.',
            attempt,
            nextAttempt: retryResult.nextAttempt,
            statusCode
          });
          return;
        }

        res.status(200).json({
          success: true,
          message: 'Automatic polling finished after transient errors. Manual check required.',
          status: 'MANUAL_REQUIRED',
          attempt,
          statusCode,
          manualRequired: true
        });
        return;
      }
    } catch (_ignored) {
      // Se falhar ao interpretar payload, segue fallback de erro terminal
    }

    // Tentar atualizar estado para FAILED
    try {
      const payload = JSON.parse(
        Buffer.from((req.body.message?.data || ''), 'base64').toString() || req.body
      );
      const { tenantId, integrationId } = payload;

      if (tenantId && integrationId) {
        await StateManager.transitionWithError(
          tenantId,
          integrationId,
          'FAILED',
          `Erro no polling: ${error.message}`
        );
      }
    } catch (e) {
      // Silent fail na atualização de state
    }

    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});
