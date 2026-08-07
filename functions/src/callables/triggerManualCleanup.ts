import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { requireAdmin, tenantCollection } from '../services/tenantAccess';
import { AuditLogger } from '../services/auditLogger';

const MAX_ITERATIONS = 1000;

async function deleteInBatches(
  query: admin.firestore.Query,
  db: admin.firestore.Firestore
): Promise<number> {
  let deleted = 0;
  let hasMore = true;
  let iterations = 0;
  while (hasMore && iterations++ < MAX_ITERATIONS) {
    const snap = await query.limit(500).get();
    if (snap.empty) { hasMore = false; break; }
    const batch = db.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    deleted += snap.size;
    if (snap.size < 500) hasMore = false;
  }
  return deleted;
}

export const triggerManualCleanup = functions.https.onCall(async (request) => {
  const callerUid = await requireAdmin(request.auth);

  const { tenantId } = request.data as { tenantId: string };

  if (!tenantId) {
    throw new functions.https.HttpsError('invalid-argument', 'tenantId é obrigatório.');
  }

  const db = admin.firestore();
  const now = admin.firestore.Timestamp.now();

  const logsDeleted = await deleteInBatches(
    tenantCollection(tenantId, 'integration_logs').where('expiresAt', '<', now),
    db
  );
  const auditDeleted = await deleteInBatches(
    tenantCollection(tenantId, 'auditLogs').where('expiresAt', '<', now),
    db
  );

  const deletedCount = logsDeleted + auditDeleted;

  await AuditLogger.logAdminAction({
    action: 'manual-cleanup',
    tenantId,
    performedBy: callerUid,
    after: { deletedCount },
  });

  return { deletedCount };
});
