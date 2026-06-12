/**
 * processPollingTask — handler HTTP para Cloud Tasks (Story 3.3)
 *
 * Acionado pelo Cloud Tasks após PROCESSING→SENT. Consulta status no Avalara
 * e transiciona: CONFIRMED, rejected (FAILED) ou retry.
 * Sempre retorna HTTP 200 para evitar retries automáticos do Cloud Tasks.
 */

import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import TaskQueueManager from '../services/taskQueueManager';
import { AvalaraFiscalService } from '../services/avalaraFiscalService';
import { StateManager } from '../services/stateManager';
import { AuditLogger } from '../services/auditLogger';
import { IntegrationLogManager } from '../services/integrationLogManager';
import { tenantDoc } from '../services/tenantAccess';

const logManager = new IntegrationLogManager();
const SYSTEM_USER = 'system:polling-task';
const TERMINAL_STATUSES = new Set(['confirmed', 'rejected', 'failed']);

function parseTaskPayload(body: any): {
  tenantId?: string;
  integrationId?: string;
  modelo?: '55' | '57';
  attempt?: number;
} {
  try {
    if (body?.message?.data) {
      return JSON.parse(Buffer.from(body.message.data, 'base64').toString('utf8'));
    }
    if (typeof body === 'string') return JSON.parse(body);
    if (Buffer.isBuffer(body)) return JSON.parse(body.toString('utf8'));
    return body || {};
  } catch {
    return {};
  }
}

/**
 * processPollingTask — HTTP Cloud Function chamada pelo Cloud Tasks.
 * Polling assíncrono de status contra a API Avalara.
 */
export const processPollingTask = functions.https.onRequest(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(200).send('Method Not Allowed');
    return;
  }

  const payload = parseTaskPayload(req.body);
  const { tenantId, integrationId: logId, modelo = '55', attempt = 1 } = payload;

  if (!tenantId || !logId) {
    console.error('processPollingTask: payload inválido', req.body);
    res.status(200).json({ error: 'invalid_payload' });
    return;
  }

  let capturedFromState = '';
  try {
    console.log(`[Polling] log=${logId} tentativa=${attempt}`);

    // Ler log do Firestore
    const logRef = tenantDoc(tenantId, 'integration_logs', logId);
    const logSnap = await logRef.get();

    if (!logSnap.exists) {
      console.warn(`processPollingTask: log ${logId} não encontrado`);
      res.status(200).json({ error: 'log_not_found' });
      return;
    }

    const logData = logSnap.data() as Record<string, any>;
    const currentStatus: string = logData.status || '';
    capturedFromState = currentStatus.toUpperCase();

    // Idempotência: estado terminal → nada a fazer
    if (TERMINAL_STATUSES.has(currentStatus.toLowerCase())) {
      console.log(`processPollingTask: log ${logId} já terminal (${currentStatus})`);
      res.status(200).json({ skipped: true, status: currentStatus });
      return;
    }

    const avalaraDocumentId: string | undefined = logData.avalaraId || logData.integrationId;
    const environment: 'sandbox' | 'production' = logData.environment || 'sandbox';

    if (!avalaraDocumentId) {
      const msg = 'avalaraDocumentId ausente no log';
      console.error(`processPollingTask: ${msg} — log ${logId}`);
      await _fail(tenantId, logId, msg, attempt, modelo as '55' | '57', req, capturedFromState);
      res.status(200).json({ error: 'missing_avalara_id' });
      return;
    }

    // Consultar status no Avalara
    const { status: avalaraStatus, errorMessage } = await AvalaraFiscalService.checkStatus(
      tenantId, environment, avalaraDocumentId
    );
    const normalized = avalaraStatus.toLowerCase();
    console.log(`[Polling] log=${logId} avalaraStatus=${avalaraStatus}`);

    if (normalized === 'confirmed' || normalized === 'approved') {
      // SENT → CONFIRMED
      await StateManager.transitionState(tenantId, logId, 'CONFIRMED', 'Confirmado pelo Avalara');
      await AuditLogger.logStateTransition(tenantId, SYSTEM_USER, logId, 'SENT', 'CONFIRMED', 'Confirmado pelo Avalara', req);
      await logManager.updateLog(tenantId, logId, {
        status: 'confirmed',
        processLogs: [`✅ Confirmado pelo Avalara (tentativa ${attempt})`],
      } as any);
      await TaskQueueManager.markTaskCompleted(tenantId, logId, { avalaraStatus });
      console.log(`[Polling] log=${logId} → CONFIRMED`);

    } else if (normalized === 'rejected' || normalized === 'denied') {
      // SENT → FAILED (status log = 'rejected')
      const msg = errorMessage || 'Rejeitado pelo Avalara';
      await StateManager.transitionWithError(tenantId, logId, 'FAILED', msg);
      await AuditLogger.logStateTransition(tenantId, SYSTEM_USER, logId, 'SENT', 'FAILED', msg, req);
      await logManager.updateLog(tenantId, logId, {
        status: 'rejected',
        error: msg,
        processLogs: [`❌ Rejeitado pelo Avalara (tentativa ${attempt}): ${msg}`],
      } as any);
      await TaskQueueManager.markTaskFailed(tenantId, logId, msg, attempt);
      console.log(`[Polling] log=${logId} → rejected — ${msg}`);

    } else if (normalized === 'pending' || normalized === 'processing') {
      // Ainda aguardando — retry ou esgotamento
      const retried = await TaskQueueManager.enqueueRetry(
        tenantId, logId, modelo as '55' | '57', attempt, 'Ainda em processamento na Avalara'
      );
      if (!retried) {
        const msg = `Esgotadas todas as tentativas de polling (${attempt})`;
        await _fail(tenantId, logId, msg, attempt, modelo as '55' | '57', req, capturedFromState);
        console.warn(`[Polling] log=${logId} → esgotado após ${attempt} tentativas`);
      } else {
        console.log(`[Polling] log=${logId} → retry enfileirado (tentativa ${attempt + 1})`);
      }

    } else {
      // Status desconhecido — retry conservador
      console.warn(`[Polling] log=${logId} status desconhecido: ${avalaraStatus}`);
      const retried = await TaskQueueManager.enqueueRetry(
        tenantId, logId, modelo as '55' | '57', attempt, `Status desconhecido: ${avalaraStatus}`
      );
      if (!retried) {
        await _fail(tenantId, logId, `Status desconhecido após ${attempt} tentativas: ${avalaraStatus}`, attempt, modelo as '55' | '57', req, capturedFromState);
      }
    }

  } catch (error: any) {
    const errorMsg = error.message || String(error);
    console.error(`processPollingTask: erro técnico — ${errorMsg}`);

    const statusCode = error?.response?.status as number | undefined;
    const isTransient = !statusCode || statusCode === 204 || statusCode === 408 || statusCode >= 500;

    if (isTransient && tenantId && logId) {
      const retried = await TaskQueueManager.enqueueRetry(
        tenantId, logId, (modelo || '55') as '55' | '57', attempt || 1, errorMsg
      ).catch(() => false);

      if (!retried) {
        await _fail(tenantId, logId, errorMsg, attempt || 1, (modelo || '55') as '55' | '57', req, capturedFromState);
      }
    } else if (tenantId && logId) {
      await _fail(tenantId, logId, errorMsg, attempt || 1, (modelo || '55') as '55' | '57', req, capturedFromState);
    }
  }

  // Sempre 200 — Cloud Tasks não retenta
  res.status(200).json({ processed: true });
});

async function _fail(
  tenantId: string,
  logId: string,
  errorMsg: string,
  attempt: number,
  modelo: '55' | '57',
  req: any,
  fromState: string = 'SENT'
): Promise<void> {
  try {
    await StateManager.transitionWithError(tenantId, logId, 'FAILED', errorMsg);
    await AuditLogger.logStateTransition(tenantId, SYSTEM_USER, logId, fromState || 'SENT', 'FAILED', errorMsg, req);
    await logManager.updateLog(tenantId, logId, {
      status: 'failed',
      error: errorMsg,
    });
    if (attempt > 0) {
      await TaskQueueManager.markTaskFailed(tenantId, logId, errorMsg, attempt);
    }
  } catch (e) {
    console.error('processPollingTask._fail: erro ao marcar FAILED:', e);
  }
}
