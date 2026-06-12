import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { SecretManagerService } from '../services/secretManager';
import { AuditLogger } from '../services/auditLogger';
import { requireTenantAccess } from '../services/tenantAccess';

const getDb = () => admin.firestore();
const getSecretManager = () => new SecretManagerService();

/**
 * Cloud Function para salvar credenciais Avalara de forma segura (POR CLIENTE/TENANT)
 * - clientSecret vai para Secret Manager (sem exposição ao frontend)
 * - clientId e environment vão para Firestore (informações públicas internas)
 * 
 * Credenciais são armazenadas em: /tenants/{tenantId}/credentials/{environment}
 */
export const saveCredentialsSecurely = functions.https.onCall(async (request) => {
  try {
    if (!request.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Usuário não autenticado'
      );
    }

    const { clientId, clientSecret, environment, tenantId } = request.data as {
      clientId: string;
      clientSecret: string;
      environment: 'sandbox' | 'production';
      tenantId: string;
    };

    // Debug: Log dos dados recebidos
    console.log('[saveCredentialsSecurely] Dados recebidos:', {
      clientId: clientId ? 'OK' : 'MISSING',
      clientSecret: clientSecret ? 'OK' : 'MISSING',
      environment: environment || 'MISSING',
      tenantId: tenantId || 'MISSING',
    });

    // Validações
    if (!clientId || !clientSecret || !environment || !tenantId) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'Dados incompletos: clientId, clientSecret, environment e tenantId são obrigatórios'
      );
    }

    if (environment !== 'sandbox' && environment !== 'production') {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'Environment deve ser "sandbox" ou "production"'
      );
    }

    // Verificar acesso ao tenant antes de qualquer operação de dados
    await requireTenantAccess(tenantId, request.auth);

    console.log(`💾 Salvando credenciais Avalara para tenant ${tenantId} (${environment})`);

    // 1. Salvar clientSecret no Secret Manager (seguro, sem acesso frontend)
    await getSecretManager().saveSecret(tenantId, environment, clientSecret);

    // 2. Salvar metadata no Firestore (credenciais do cliente)
    await getDb()
      .collection('tenants')
      .doc(tenantId)
      .collection('credentials')
      .doc(environment)
      .set({
        clientId,
        environment,
        hasSecret: true, // Flag indicando que secret existe no Secret Manager
        updatedAt: admin.firestore.Timestamp.now(),
        updatedBy: request.auth.uid,
      });

    // 3. Invalidar token cacheado — forçar re-autenticação com novas credenciais
    try {
      await getDb()
        .collection('tenants').doc(tenantId)
        .collection('auth_cache').doc(environment)
        .delete();
      console.log(`🔑 Cache de token invalidado para ${tenantId}/${environment}`);
    } catch (cacheErr) {
      console.warn(`⚠️ Falha ao invalidar cache de token (não-crítico):`, cacheErr);
    }

    // 4. Registrar auditoria
    await AuditLogger.logCredentialsSaved(
      request.auth.uid,
      tenantId,
      environment,
      clientId,
      request
    );
    await AuditLogger.logAdminAction({
      action: 'save-credentials',
      tenantId,
      performedBy: request.auth.uid,
      after: { environment, clientId },
    });

    console.log(`✅ Credenciais do tenant ${tenantId} salvas com sucesso`);

    return {
      success: true,
      message: `✅ Credenciais ${environment} salvas com sucesso!`,
      clientId,
      environment,
      tenantId,
    };
  } catch (error: any) {
    console.error('[saveCredentialsSecurely] Erro:', error);

    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    throw new functions.https.HttpsError(
      'internal',
      'Erro ao salvar credenciais: ' + error.message
    );
  }
});
