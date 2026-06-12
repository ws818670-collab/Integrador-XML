import * as admin from 'firebase-admin';
import { tenantDoc } from './tenantAccess';

export const DEFAULT_RETENTION_DAYS = 90;

class _RetentionService {
  async calculateExpiresAt(tenantId?: string): Promise<admin.firestore.Timestamp> {
    let days = DEFAULT_RETENTION_DAYS;
    if (tenantId) {
      try {
        const snap = await tenantDoc(tenantId, 'config', 'settings').get();
        if (snap.exists) {
          const d = (snap.data() ?? {}).retentionDays;
          if (typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 3650) days = d;
        }
      } catch (_) {
        // usa default
      }
    }
    return admin.firestore.Timestamp.fromDate(
      new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    );
  }
}

export const RetentionService = new _RetentionService();
