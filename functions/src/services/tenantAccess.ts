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
