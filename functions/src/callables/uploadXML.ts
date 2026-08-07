/**
 * uploadXML — ponto de entrada do fluxo de integração (Story 3.1)
 *
 * Responsabilidades:
 * 1. Autenticação + controle de acesso ao tenant
 * 2. Validação rápida (tamanho/formato) — rejeita SEM criar log
 * 3. Validação estrutural completa — rejeita SEM criar log
 * 4. Verificação de idempotência — retorna resultado anterior se XML já processado com sucesso
 * 5. Upload do XML para Cloud Storage
 * 6. Criação do log de integração com status PENDING e schema canônico
 *
 * O processamento (XML→JSON + envio Avalara) é responsabilidade de processXMLDirect (Story 3.2).
 */

import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { requireTenantAccess, tenantCollection } from '../services/tenantAccess';
import { XMLValidator } from '../services/xmlValidator';
import { IdempotencyManager } from '../services/idempotencyManager';
import { StorageService } from '../services/storageService';
import { RetentionService } from '../services/retentionService';
import { enforceRateLimit } from '../services/rateLimiter';

const storageService = new StorageService();

export const uploadXML = functions.https.onCall(async (request) => {
  if (!request.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Autenticação necessária.');
  }

  const {
    modelo,
    fileName,
    content: xmlContent,
    tenantId,
    environment,
  } = request.data as {
    modelo: '55' | '57';
    fileName: string;
    content: string;
    tenantId: string;
    environment?: 'sandbox' | 'production';
  };

  if (!tenantId || !modelo || !fileName || !xmlContent) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      'Dados incompletos: tenantId, modelo, fileName e content são obrigatórios.'
    );
  }

  await requireTenantAccess(tenantId, request.auth);
  await enforceRateLimit({ action: 'uploadXML', uid: request.auth.uid, maxCalls: 60, windowSeconds: 300 });

  // 1. Validação rápida (tamanho/formato) — rejeita SEM criar log
  const quick = XMLValidator.validateQuick(xmlContent, 10);
  if (!quick.valid) {
    const msg = quick.error || 'Arquivo inválido';
    const isSize = msg.toLowerCase().includes('grande') || msg.toLowerCase().includes('limit');
    throw new functions.https.HttpsError(
      'invalid-argument',
      isSize ? 'Arquivo excede o limite de 10MB.' : msg
    );
  }

  // 2. Validação estrutural completa — rejeita SEM criar log
  const full = await XMLValidator.validate(xmlContent, modelo);
  if (!full.valid) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      `XML com estrutura inválida: ${full.errors.join(' | ')}`
    );
  }

  // 3. Verificação de idempotência
  const xmlHash = IdempotencyManager.calculateHash(xmlContent, tenantId, modelo);
  const idempotency = await IdempotencyManager.checkIdempotency(tenantId, xmlHash);

  if (idempotency.found && idempotency.data?.status === 'success') {
    await IdempotencyManager.incrementRetryCount(tenantId, xmlHash);
    return {
      success: true,
      isIdempotent: true,
      logId: (idempotency.data.result as any)?.logId ?? null,
      filePath: (idempotency.data.result as any)?.xmlStoragePath ?? null,
      status: 'confirmed',
      message: 'XML já processado anteriormente com sucesso.',
    };
  }

  // 4. Upload do XML para Cloud Storage
  const safeName = fileName.replace(/[\\/:*?"<>|]/g, '_');
  const stampedName = `${Date.now()}-${safeName}`;
  const filePath = await storageService.uploadXML(modelo, stampedName, xmlContent, tenantId);

  // 5. Criar log de integração com schema canônico
  const now = admin.firestore.Timestamp.now();
  const expiresAt = await RetentionService.calculateExpiresAt(tenantId);

  const logData: Record<string, unknown> = {
    // Campos canônicos
    tenantId,
    model: modelo,
    xmlHash,
    xmlFileName: fileName,
    xmlStoragePath: filePath,
    mappingRuleVersion: null,
    uploadedBy: request.auth.uid,
    expiresAt,
    retryCount: 0,
    status: 'PENDING',
    environment: environment ?? null,
    // Campos legados (backward compat com queries existentes)
    fileName,
    modelo,
    userId: request.auth.uid,
    createdAt: now,
    updatedAt: now,
  };

  const logRef = await tenantCollection(tenantId, 'integration_logs').add(logData);

  return {
    success: true,
    isIdempotent: false,
    logId: logRef.id,
    filePath,
  };
});
