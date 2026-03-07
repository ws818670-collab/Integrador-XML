import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { SecretManagerService } from '../services/secretManager';
import { requireTenantAccess } from '../services/tenantAccess';
import { AuditLogger } from '../services/auditLogger';

const db = admin.firestore();
const secretManager = new SecretManagerService();

/**
 * Exclui credenciais Avalara de forma segura para um tenant + ambiente.
 * - Remove metadata em /tenants/{tenantId}/credentials/{environment}
 * - Remove secret do Secret Manager (se existir)
 */
export const deleteCredentialsSecurely = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'Usuario nao autenticado');
    }

    const { tenantId, environment } = request.data as {
      tenantId?: string;
      environment?: 'sandbox' | 'production';
    };

    if (!tenantId || !environment) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'tenantId e environment sao obrigatorios'
      );
    }

    if (environment !== 'sandbox' && environment !== 'production') {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'environment deve ser "sandbox" ou "production"'
      );
    }

    await requireTenantAccess(tenantId, request.auth);

    // Remover metadata do Firestore (idempotente)
    await db
      .collection('tenants')
      .doc(tenantId)
      .collection('credentials')
      .doc(environment)
      .delete();

    // Remover secret no Secret Manager (idempotente: se nao existir, so registra warning)
    await secretManager.deleteSecret(tenantId, environment);

    await AuditLogger.log(
      'CREDENTIALS_DELETED',
      request.auth.uid,
      {
        message: `Credenciais removidas para ${environment}`,
      },
      request,
      tenantId,
      environment
    );

    return {
      success: true,
      message: `Credenciais ${environment} removidas com sucesso`,
      tenantId,
      environment,
    };
  } catch (error: any) {
    console.error('[deleteCredentialsSecurely] Erro:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      'Erro ao excluir credenciais: ' + (error?.message || String(error))
    );
  }
});
