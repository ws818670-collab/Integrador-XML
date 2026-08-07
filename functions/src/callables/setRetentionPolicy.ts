import * as functions from 'firebase-functions';
import { requireAdmin, tenantDoc } from '../services/tenantAccess';
import { AuditLogger } from '../services/auditLogger';

export const setRetentionPolicy = functions.https.onCall(async (request) => {
  const callerUid = await requireAdmin(request.auth);

  const { tenantId, retentionDays } = request.data as { tenantId: string; retentionDays: number };

  if (!tenantId) {
    throw new functions.https.HttpsError('invalid-argument', 'tenantId é obrigatório.');
  }
  if (typeof retentionDays !== 'number' || !Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
    throw new functions.https.HttpsError('invalid-argument', 'retentionDays deve ser um número inteiro entre 1 e 3650.');
  }

  const configRef = tenantDoc(tenantId, 'config', 'settings');
  const beforeSnap = await configRef.get();
  const before = beforeSnap.exists ? (beforeSnap.data() ?? {}) : {};

  await configRef.set({ retentionDays }, { merge: true });

  await AuditLogger.logAdminAction({
    action: 'set-retention-policy',
    tenantId,
    performedBy: callerUid,
    before: before as Record<string, unknown>,
    after: { retentionDays },
  });

  return { success: true };
});
