/**
 * Cloud Function handler para processar polling assíncrono
 * Chamada por Cloud Tasks com retry exponencial
 * Created: 2026-02-12
 */

import * as functions from 'firebase-functions';
import axios from 'axios';
import TaskQueueManager from '../services/taskQueueManager';
import { StateManager } from '../services/stateManager';
import { AuditLogger } from '../services/auditLogger';
import { IntegrationLogManager } from '../services/integrationLogManager';
import { tenantCollection, tenantDoc } from '../services/tenantAccess';

const logManager = new IntegrationLogManager();
const maxPollingAttempts = 30;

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
    // Decodificar payload base64 de Cloud Tasks
    const payload = JSON.parse(
      Buffer.from(req.body.message?.data || '', 'base64').toString() ||
      req.body
    );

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
      ? `https://api-gateway.sandbox.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe/${avalaraId}`
      : `https://api-gateway.avalarabrasil.com.br/taxcompliance/v2/fiscal/dfe/${avalaraId}`;

    const pollingResponse = await axios.get(pollingEndpoint, {
      headers: { 'Authorization': `Bearer ${accessToken}` }
    });

    const status = pollingResponse.data.status?.toUpperCase() || 'UNKNOWN';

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

      const errorMessage = `Documento rejeitado pela Avalara: ${pollingResponse.data.details || 'Sem detalhes'}`;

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
      if (attempt < maxPollingAttempts) {
        console.log(`⏳ Documento ainda processando, reenfileirando... (${attempt}/${maxPollingAttempts})`);

        const reenqueued = await TaskQueueManager.enqueueRetry(
          tenantId,
          integrationId,
          modelo,
          attempt,
          `Ainda em processamento na Avalara`
        );

        if (reenqueued) {
          res.status(202).json({
            success: true,
            message: 'Requeued for polling',
            status,
            attempt,
            nextAttempt: attempt + 1
          });
        } else {
          // Superou tentativas
          const failMsg = `Documento não foi confirmado após ${maxPollingAttempts} tentativas`;
          await StateManager.transitionWithError(
            tenantId,
            integrationId,
            'FAILED',
            failMsg
          );
          await logManager.updateLog(tenantId, integrationId, {
            status: 'failed',
            error: failMsg,
            processLogs: [`Superado limite de ${maxPollingAttempts} tentativas`]
          });

          res.status(408).json({
            success: false,
            message: 'Max polling attempts exceeded',
            error: failMsg,
            attempt
          });
        }
      } else {
        // Superou tentativas máximas
        const failMsg = `Documento não foi confirmado após ${maxPollingAttempts} tentativas`;
        await StateManager.transitionWithError(
          tenantId,
          integrationId,
          'FAILED',
          failMsg
        );
        await logManager.updateLog(tenantId, integrationId, {
          status: 'failed',
          error: failMsg,
          processLogs: [`Superado limite de ${maxPollingAttempts} tentativas`]
        });

        res.status(408).json({
          success: false,
          message: 'Max polling attempts exceeded',
          error: failMsg,
          attempt
        });
      }
    } else {
      // Status desconhecido
      console.warn(`⚠️  Status desconhecido da Avalara: ${status}`);

      if (attempt < maxPollingAttempts) {
        const reenqueued = await TaskQueueManager.enqueueRetry(
          tenantId,
          integrationId,
          modelo,
          attempt,
          `Status desconhecido: ${status}`
        );

        if (reenqueued) {
          res.status(202).json({
            success: true,
            message: 'Requeued due to unknown status',
            status,
            attempt
          });
        } else {
          const failMsg = `Status desconhecido após ${maxPollingAttempts} tentativas`;
          await StateManager.transitionWithError(
            tenantId,
            integrationId,
            'FAILED',
            failMsg
          );
          res.status(400).json({ success: false, error: failMsg });
        }
      } else {
        const failMsg = `Status desconhecido após ${maxPollingAttempts} tentativas`;
        await StateManager.transitionWithError(
          tenantId,
          integrationId,
          'FAILED',
          failMsg
        );
        res.status(400).json({ success: false, error: failMsg });
      }
    }
  } catch (error: any) {
    console.error('❌ Erro ao processar polling task:', error.message);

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
