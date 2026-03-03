/**
 * Cloud Function Callable: Gerenciar políticas de retenção
 * - Executar cleanup manualmente
 * - Obter informações de retenção
 * - Obter estatísticas
 */

import * as functions from 'firebase-functions';
import { LifecycleManager } from '../services/lifecycleManager';
import { AuditLogger } from '../services/auditLogger';

const lifecycleManager = new LifecycleManager();

export const manageRetention = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
    }

    // Verificar se é admin
    const isAdmin = request.auth.token.role === 'admin';
    if (!isAdmin) {
      throw new functions.https.HttpsError('permission-denied', 'Apenas admins podem gerenciar retenção');
    }

    const { action, tenantId, logId } = request.data;

    // Audit log
    await AuditLogger.log(
      'RETENTION_MANAGEMENT',
      request.auth.uid,
      { operation: action },
      request,
      tenantId || '_system'
    ).catch(err => console.error('Erro ao logar:', err));

    // Executar ação solicitada
    switch (action) {
      case 'cleanup': {
        console.log(`👤 Admin ${request.auth.uid} executando cleanup manualmente`);
        const result = await lifecycleManager.executeRetentionCleanup();
        return {
          success: result.success,
          docsDeleted: result.docsDeleted,
          errors: result.errors,
          message: `${result.docsDeleted} documentos deletados`
        };
      }

      case 'getRetentionInfo': {
        if (!tenantId || !logId) {
          throw new functions.https.HttpsError(
            'invalid-argument',
            'tenantId e logId são obrigatórios'
          );
        }
        const info = await lifecycleManager.getRetentionInfo(tenantId, logId);
        return {
          retentionDays: info.retentionDays,
          expiresAt: info.expiresAt.toISOString(),
          deletionScheduled: info.deletionScheduled,
          daysUntilDeletion: Math.max(
            0,
            Math.floor((info.expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
          )
        };
      }

      case 'getStats': {
        const stats = await lifecycleManager.getRetentionStats();
        return {
          policies: stats.policies.map(p => ({
            collection: p.collection,
            subcollection: p.subcollection,
            ttlDays: p.ttlDays,
            description: p.description
          })),
          estimatedDocumentsToDelete: stats.estimatedDocumentsToDelete,
          lastCleanup: stats.lastCleanup,
          nextCleanupScheduled: stats.nextCleanupScheduled?.toISOString()
        };
      }

      default:
        throw new functions.https.HttpsError(
          'invalid-argument',
          `Ação desconhecida: ${action}`
        );
    }
  } catch (error) {
    console.error('Erro em manageRetention:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      `Erro ao gerenciar retenção: ${error instanceof Error ? error.message : String(error)}`
    );
  }
});
