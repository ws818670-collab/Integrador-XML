import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import axios from 'axios';
import { getAvalaraToken } from '../services/avalaraTokenManager';
import { requireTenantAccess, tenantCollection } from '../services/tenantAccess';
import { enforceRateLimit } from '../services/rateLimiter';

function normalizeStatus(value: unknown): string {
  return String(value || '').toUpperCase();
}

function extractStatusFromAvalaraResponse(httpStatus: number, payload: any): {
  httpStatus: number;
  integrationStatus: string;
  details?: string;
} {
  const effectiveHttpStatus = Number(payload?.httpStatusCode || httpStatus || 200);
  const integrationStatus = normalizeStatus(
    payload?.status ||
    payload?.integrationStatus ||
    (effectiveHttpStatus >= 400 ? 'REJECTED' : effectiveHttpStatus === 204 ? 'PENDING' : 'CONFIRMED')
  );

  let details: string | undefined;
  const errors = payload?.result?.errors;
  if (errors && typeof errors === 'object' && Object.keys(errors).length > 0) {
    details = Object.entries(errors)
      .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join('; ') : String(msgs)}`)
      .join(' | ');
  } else {
    details = payload?.result?.title || payload?.message;
  }

  return { httpStatus: effectiveHttpStatus, integrationStatus, details };
}

export const checkIntegrationStatusManual = functions.https.onCall(async (request) => {
  if (!request.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
  }

  const data = request.data as {
    tenantId?: string;
    logId?: string;
  };

  if (!data?.tenantId || !data?.logId) {
    throw new functions.https.HttpsError('invalid-argument', 'tenantId e logId são obrigatórios');
  }

  await requireTenantAccess(data.tenantId, request.auth);
  await enforceRateLimit({ action: 'checkIntegrationStatusManual', uid: request.auth.uid, maxCalls: 30, windowSeconds: 300 });

  const logRef = tenantCollection(data.tenantId, 'integration_logs').doc(data.logId);
  const logSnap = await logRef.get();

  if (!logSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'Log não encontrado');
  }

  const logData = logSnap.data() as any;
  const avalaraId = logData?.avalaraId || logData?.integrationId;
  const environment = (logData?.environment || 'sandbox') as 'sandbox' | 'production';

  if (!avalaraId) {
    throw new functions.https.HttpsError('failed-precondition', 'ID de integração não encontrado no log');
  }

  const accessToken = await getAvalaraToken(data.tenantId, environment);
  const pollingEndpoint = environment === 'sandbox'
    ? `https://api-taxcompliance.sandbox.avalarabrasil.com.br/v2/integration/${avalaraId}`
    : `https://api-taxcompliance.avalarabrasil.com.br/v2/integration/${avalaraId}`;

  const pollingResponse = await axios.get(pollingEndpoint, {
    validateStatus: (status) => (status >= 200 && status < 300) || status === 204,
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const nowLog = `🔎 Consulta manual executada em ${new Date().toLocaleString('pt-BR')}`;

  if (pollingResponse.status === 204 || !pollingResponse.data) {
    await logRef.update({
      status: 'pending',
      processLogs: admin.firestore.FieldValue.arrayUnion(`${nowLog}: 204 No Content`),
      updatedAt: new Date(),
    });

    return {
      success: true,
      logId: data.logId,
      httpStatus: 204,
      integrationStatus: 'PENDING',
      message: '204 No Content - integração ainda sem retorno final',
    };
  }

  const parsed = extractStatusFromAvalaraResponse(pollingResponse.status, pollingResponse.data);
  const integrationStatus = parsed.integrationStatus;

  if (integrationStatus === 'CONFIRMED' || integrationStatus === 'APPROVED') {
    await logRef.update({
      status: 'success',
      processLogs: admin.firestore.FieldValue.arrayUnion(
        `${nowLog}: status ${integrationStatus}`,
        '✅ Confirmado via consulta manual'
      ),
      updatedAt: new Date(),
    });

    return {
      success: true,
      logId: data.logId,
      httpStatus: parsed.httpStatus,
      integrationStatus,
      message: 'Documento confirmado',
    };
  }

  if (integrationStatus === 'REJECTED' || integrationStatus === 'DENIED') {
    const details = parsed.details || pollingResponse.data?.details || 'Sem detalhes';
    await logRef.update({
      status: 'failed',
      error: `Documento rejeitado na consulta manual: ${details}`,
      processLogs: admin.firestore.FieldValue.arrayUnion(
        `${nowLog}: status ${integrationStatus}`,
        `❌ Rejeitado via consulta manual: ${details}`
      ),
      updatedAt: new Date(),
    });

    return {
      success: true,
      logId: data.logId,
      httpStatus: parsed.httpStatus,
      integrationStatus,
      message: 'Documento rejeitado',
      details,
    };
  }

  await logRef.update({
    status: 'pending',
    processLogs: admin.firestore.FieldValue.arrayUnion(`${nowLog}: status ${integrationStatus || 'UNKNOWN'}`),
    updatedAt: new Date(),
  });

  return {
    success: true,
    logId: data.logId,
    httpStatus: parsed.httpStatus,
    integrationStatus: integrationStatus || 'UNKNOWN',
    message: 'Integração ainda sem status final',
  };
});
