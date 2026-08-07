import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { AuditLogger } from '../services/auditLogger';
import { requireAdmin } from '../services/tenantAccess';

const STORAGE_BUCKET = 'integrador-xml-xmlfiles';

async function deleteStorageFiles(tenantId: string): Promise<number> {
  const bucket = admin.storage().bucket(STORAGE_BUCKET);
  const [files] = await bucket.getFiles({ prefix: `${tenantId}/` });
  if (files.length === 0) return 0;
  await Promise.all(files.map((f) => f.delete()));
  return files.length;
}

export const deleteTenant = functions.https.onCall(async (request) => {
  const callerUid = await requireAdmin(request.auth);

  const { tenantId } = request.data as { tenantId?: unknown };
  if (!tenantId || typeof tenantId !== 'string' || !tenantId.trim()) {
    throw new functions.https.HttpsError('invalid-argument', 'tenantId é obrigatório');
  }

  const db = admin.firestore();
  const tenantRef = db.collection('tenants').doc(tenantId);
  const tenantSnap = await tenantRef.get();

  if (!tenantSnap.exists) {
    throw new functions.https.HttpsError('not-found', `Tenant ${tenantId} não encontrado`);
  }

  const tenantName = (tenantSnap.data()?.name as string) || tenantId;

  // Registra no audit log ANTES de excluir (enquanto o tenant ainda existe)
  try {
    await AuditLogger.log(
      'DELETE_TENANT',
      callerUid,
      { tenantName, tenantId },
      request,
      tenantId
    );
  } catch {
    // audit log falhou — continua com a exclusão
  }

  // Apaga todos os arquivos de Storage do tenant
  const filesDeleted = await deleteStorageFiles(tenantId);

  // Apaga o documento do tenant e todas as subcoleções recursivamente
  await db.recursiveDelete(tenantRef);

  return { success: true, tenantName, storageFilesDeleted: filesDeleted };
});
