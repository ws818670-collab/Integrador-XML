import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';

function getDb() {
  return admin.firestore();
}

export interface TenantAccessResult {
  userId: string;
  isAdmin: boolean;
}

export type CallableAuth = { uid: string; token: Record<string, any> } | undefined;

export function tenantCollection(tenantId: string, collectionName: string) {
  return getDb().collection('tenants').doc(tenantId).collection(collectionName);
}

export function tenantDoc(tenantId: string, collectionName: string, docId: string) {
  return tenantCollection(tenantId, collectionName).doc(docId);
}

/**
 * Exige que o chamador seja admin, reconsultando o estado ATUAL no Firebase Auth
 * em vez de confiar cegamente em `auth.token.role` (custom claim do JWT já emitido).
 *
 * Por quê: a claim de um ID token já emitido não muda até o token expirar
 * (até 1h) ou até uma revogação ser checada explicitamente — o que as
 * callables (`onCall`) NÃO fazem por padrão. Sem isto, um admin excluído ou
 * rebaixado continuaria conseguindo executar ações admin-only durante essa
 * janela. Aqui, sempre que o token alega ser admin, confirmamos contra o
 * registro atual do usuário no Auth (que reflete revogação/exclusão/mudança
 * de claim imediatamente).
 */
export async function requireAdmin(auth: CallableAuth): Promise<string> {
  if (!auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
  }

  if (auth.token.role !== 'admin' && auth.token.admin !== true) {
    throw new functions.https.HttpsError('permission-denied', 'Apenas administradores podem executar esta operação');
  }

  try {
    const userRecord = await admin.auth().getUser(auth.uid);
    const currentRole = userRecord.customClaims?.role;
    const currentIsAdmin = userRecord.customClaims?.admin === true;
    if (userRecord.disabled || (currentRole !== 'admin' && !currentIsAdmin)) {
      throw new functions.https.HttpsError('permission-denied', 'Privilégio de administrador não é mais válido');
    }
  } catch (error) {
    if (error instanceof functions.https.HttpsError) throw error;
    // Usuário não encontrado no Auth (excluído) ou erro ao consultar — nega por segurança
    throw new functions.https.HttpsError('permission-denied', 'Não foi possível confirmar privilégio de administrador');
  }

  return auth.uid;
}

export async function requireTenantAccess(
  tenantId: string,
  auth: CallableAuth
): Promise<TenantAccessResult> {
  if (!auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Usuário não autenticado');
  }

  const userId = auth.uid;
  const isAdmin = auth.token.role === 'admin';
  if (isAdmin) {
    return { userId, isAdmin };
  }

  const db = getDb();
  const userDoc = await db.collection('users').doc(userId).get();
  if (!userDoc.exists) {
    throw new functions.https.HttpsError('permission-denied', 'Perfil do usuário não encontrado');
  }

  const userData = userDoc.data() || {};
  const allowedClientIds = Array.isArray(userData.allowedClientIds)
    ? userData.allowedClientIds
    : [];
  const clientIds = Array.isArray(userData.clientIds) ? userData.clientIds : [];

  if (allowedClientIds.includes(tenantId) || clientIds.includes(tenantId)) {
    return { userId, isAdmin };
  }

  const groupIds = Array.isArray(userData.groupIds) ? userData.groupIds : [];
  if (groupIds.length > 0) {
    const groupDocs = await Promise.all(
      groupIds.map((groupId) => db.collection('groups').doc(groupId).get())
    );

    const hasAccess = groupDocs.some((doc) => {
      if (!doc.exists) return false;
      const groupData = doc.data() || {};
      const groupClientIds = Array.isArray(groupData.clientIds)
        ? groupData.clientIds
        : [];
      return groupClientIds.includes(tenantId);
    });

    if (hasAccess) {
      return { userId, isAdmin };
    }
  }

  throw new functions.https.HttpsError('permission-denied', 'Acesso ao tenant negado');
}
