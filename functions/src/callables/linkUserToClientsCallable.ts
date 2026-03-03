import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

const db = admin.firestore();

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
    const isAdmin = request.auth.token?.role === 'admin';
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
    const userRef = db.collection('users').doc(userId);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      throw new functions.https.HttpsError(
        'not-found',
        `Usuário '${userId}' não encontrado`
      );
    }

    // Verificar se todos os clientes existem
    for (const clientId of clientIds) {
      const clientRef = db.collection('clients').doc(clientId);
      const clientDoc = await clientRef.get();

      if (!clientDoc.exists) {
        throw new functions.https.HttpsError(
          'not-found',
          `Cliente '${clientId}' não encontrado`
        );
      }
    }

    // Atualizar usuário com os novos clientIds
    await userRef.update({
      clientIds: clientIds,
      allowedClientIds: clientIds,
      updatedAt: admin.firestore.Timestamp.now(),
    });

    // Log de sucesso
    console.log(`[linkUserToClients] Usuário ${userId} vinculado a ${clientIds.length} cliente(s)`);

    return {
      success: true,
      message: `Usuário vinculado a ${clientIds.length} cliente(s) com sucesso`,
      userId,
      clientIds,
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
