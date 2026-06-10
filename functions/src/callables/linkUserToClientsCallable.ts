import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { AuditLogger } from '../services/auditLogger';

const getDb = () => admin.firestore();

/**
 * Cloud Function para vincular usuário aos clientes/tenants
 * Atualiza o array clientIds do usuário
 * Apenas admins podem chamar essa função
 */
export const linkUserToClients = functions.https.onCall(async (request) => {
  try {
    // Verificar autenticação
    if (!request.auth) {
      throw new functions.https.HttpsError(
        'unauthenticated',
        'Usuário não autenticado'
      );
    }

    // Verificar se o usuário é admin
    const isAdmin = request.auth.token?.role === 'admin' || request.auth.token?.admin === true;
    if (!isAdmin) {
      throw new functions.https.HttpsError(
        'permission-denied',
        'Apenas administradores podem vincular usuários aos clientes'
      );
    }

    // Extrair dados do request
    const { userId, clientIds } = request.data as {
      userId: string;
      clientIds: string[];
    };

    // Validar dados de entrada
    if (!userId) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'userId é obrigatório'
      );
    }

    if (!Array.isArray(clientIds)) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'clientIds deve ser um array'
      );
    }

    // Verificar se o usuário existe
    const userRef = getDb().collection('users').doc(userId);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      throw new functions.https.HttpsError(
        'not-found',
        `Usuário '${userId}' não encontrado`
      );
    }

    const uniqueClientIds = [...new Set(clientIds)];

    // Verificar se todos os IDs existem em clients (legado) OU tenants (novo)
    for (const clientId of uniqueClientIds) {
      const [clientDoc, tenantDoc] = await Promise.all([
        getDb().collection('clients').doc(clientId).get(),
        getDb().collection('tenants').doc(clientId).get(),
      ]);

      if (!clientDoc.exists && !tenantDoc.exists) {
        throw new functions.https.HttpsError(
          'not-found',
          `Cliente/Tenant '${clientId}' não encontrado`
        );
      }
    }

    const previousClientIds: string[] = userDoc.data()?.clientIds ?? [];

    // Atualizar usuário com os novos clientIds
    await userRef.update({
      clientIds: uniqueClientIds,
      allowedClientIds: uniqueClientIds,
      updatedAt: admin.firestore.Timestamp.now(),
    });

    await AuditLogger.log(
      'update-user-access',
      request.auth.uid,
      { before: { clientIds: previousClientIds }, after: { clientIds: uniqueClientIds }, targetUserId: userId },
      request
    );

    // Log de sucesso
    console.log(`[linkUserToClients] Usuário ${userId} vinculado a ${uniqueClientIds.length} cliente(s)`);

    return {
      success: true,
      message: `Usuário vinculado a ${uniqueClientIds.length} cliente(s) com sucesso`,
      userId,
      clientIds: uniqueClientIds,
    };
  } catch (error: any) {
    console.error('[linkUserToClients] Erro:', error.message);

    // Se já é um HttpsError, propagar
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }

    // Caso contrário, envolver como erro genérico
    throw new functions.https.HttpsError(
      'internal',
      'Erro ao vincular usuário aos clientes: ' + error.message
    );
  }
});
